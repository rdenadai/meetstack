#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compareSemver, parseSemver } from "../release-semver.mjs";
import {
  LOCALES,
  MANIFEST_PATH,
  MANIFEST_SCHEMA_VERSION,
  RELEASE_INDEX_END,
  RELEASE_INDEX_PATH,
  RELEASE_INDEX_START,
  README_VERSION_END,
  README_VERSION_START,
  REPO_URL,
  loadManifest,
  renderReleaseIndexTable,
  sha256File,
} from "./generate-release-docs.mjs";

const SECRET_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
  /(?:^|[\s"'(])\/home\/[A-Za-z0-9._-]+\//m,
  /(?:^|[\s"'(])\/Users\/[A-Za-z0-9._-]+\//m,
  /[A-Za-z]:\\Users\\[^\\\s]+\\/m,
];

function parseFrontmatter(raw) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(raw);
  if (!match) return { values: null, body: raw };
  const values = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    values[line.slice(0, idx).trim()] = line
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
  }
  return { values, body: raw.slice(match[0].length) };
}

function stripFrontmatter(raw) {
  return parseFrontmatter(raw).body.trimStart();
}

function countHeadings(body, level = 2) {
  const re = new RegExp(`^#{${level}}\\s+`, "gm");
  return (body.match(re) || []).length;
}

function countBullets(body) {
  return (body.match(/^\s*[-*+]\s+/gm) || []).length;
}

function isSafeRelativePath(value) {
  if (typeof value !== "string" || !value) return false;
  if (path.isAbsolute(value)) return false;
  const normalized = path.posix.normalize(value.replace(/\\/g, "/"));
  if (normalized.startsWith("../") || normalized === "..") return false;
  return true;
}

function checkSecrets(label, content, errors) {
  for (const pattern of SECRET_PATTERNS) {
    if (pattern.test(content)) {
      errors.push(`${label}: sensitive value or local path matched ${pattern}`);
    }
  }
}

function validateDocument({
  root,
  entry,
  locale,
  document,
  errors,
  warnings,
  requireZeroPending,
}) {
  const publishedExpected = `docs/published/${locale}/release-notes-v${entry.version}.md`;
  if (!isSafeRelativePath(document.published)) {
    errors.push(`v${entry.version}: invalid published path for ${locale}`);
    return null;
  }
  if (document.published !== publishedExpected) {
    errors.push(
      `v${entry.version}: published ${locale} document must be ${publishedExpected} (got ${document.published})`,
    );
  }
  if (!isSafeRelativePath(document.canonical)) {
    errors.push(`v${entry.version}: invalid canonical path for ${locale}`);
    return null;
  }
  const allowedCanonicalPrefix = `docs/releases/v${entry.version}/`;
  if (
    !document.canonical.startsWith(allowedCanonicalPrefix) &&
    document.canonical !== document.published
  ) {
    errors.push(
      `v${entry.version}: canonical ${locale} document must be under ${allowedCanonicalPrefix} (got ${document.canonical})`,
    );
  }
  const absolutePublished = path.join(root, document.published);
  const absoluteCanonical = path.join(root, document.canonical);
  if (!fs.existsSync(absolutePublished)) {
    errors.push(
      `v${entry.version}: missing published ${locale} release notes: ${document.published}`,
    );
    return null;
  }
  if (!fs.existsSync(absoluteCanonical)) {
    errors.push(
      `v${entry.version}: missing canonical ${locale} release notes: ${document.canonical}`,
    );
  } else {
    const canonicalChecksum = sha256File(absoluteCanonical);
    if (
      document.canonicalChecksum &&
      document.canonicalChecksum !== canonicalChecksum
    ) {
      errors.push(
        `v${entry.version}: canonical ${locale} checksum mismatch (${document.canonical})`,
      );
    }
    if (
      !document.canonicalChecksum &&
      document.canonical !== document.published
    ) {
      errors.push(`v${entry.version}: missing canonicalChecksum for ${locale}`);
    }
  }
  const publishedChecksum = sha256File(absolutePublished);
  if (!document.checksum) {
    errors.push(`v${entry.version}: missing checksum for ${locale}`);
  } else if (document.checksum !== publishedChecksum) {
    errors.push(
      `v${entry.version}: published ${locale} checksum mismatch (${document.published})`,
    );
  }
  const raw = fs.readFileSync(absolutePublished, "utf8");
  checkSecrets(`${document.published}`, raw, errors);
  const { values, body } = parseFrontmatter(raw);
  if (!values) {
    errors.push(
      `v${entry.version}: missing frontmatter in ${document.published}`,
    );
    return { body: raw };
  }
  const requiredFrontmatter = {
    id: `release-notes-v${entry.version}`,
    slug: `release-notes-v${entry.version}`,
    category: "whats-new",
    locale,
    visibility: "public",
  };
  for (const [key, expected] of Object.entries(requiredFrontmatter)) {
    if (values[key] !== expected) {
      errors.push(
        `v${entry.version}: frontmatter ${key} in ${document.published} must be "${expected}" (got "${values[key] || ""}")`,
      );
    }
  }
  if (!values.title || !values.title.includes(`v${entry.version}`)) {
    errors.push(
      `v${entry.version}: frontmatter title in ${document.published} must include v${entry.version}`,
    );
  }
  if (!values.description) {
    errors.push(
      `v${entry.version}: frontmatter description missing in ${document.published}`,
    );
  }
  if (values.releaseVersion && values.releaseVersion !== entry.version) {
    errors.push(
      `v${entry.version}: frontmatter releaseVersion mismatch in ${document.published}`,
    );
  }
  if (values.releaseStatus && values.releaseStatus !== entry.status) {
    errors.push(
      `v${entry.version}: frontmatter releaseStatus mismatch in ${document.published}`,
    );
  }
  if (values.releaseType && values.releaseType !== entry.releaseType) {
    errors.push(
      `v${entry.version}: frontmatter releaseType mismatch in ${document.published}`,
    );
  }
  return { body, frontmatter: values };
}

function validateReleaseEntry({
  root,
  manifestEntry,
  errors,
  warnings,
  checkCatalog,
  requireZeroPending,
}) {
  const version = manifestEntry.version;
  const label = `v${version}`;
  const parsed = parseSemver(version);
  if (!parsed) {
    errors.push(`${label}: invalid SemVer version`);
    return;
  }
  if (!["stable", "prerelease"].includes(manifestEntry.releaseType)) {
    errors.push(`${label}: releaseType must be stable or prerelease`);
  }
  if (manifestEntry.isPrerelease !== parsed.isPrerelease) {
    errors.push(`${label}: isPrerelease flag does not match SemVer`);
  }
  if (manifestEntry.releaseType === "prerelease" && !parsed.isPrerelease) {
    errors.push(`${label}: prerelease releaseType requires prerelease SemVer`);
  }
  if (manifestEntry.releaseType === "stable" && parsed.isPrerelease) {
    errors.push(`${label}: stable releaseType cannot use prerelease SemVer`);
  }
  if (
    !["published", "candidate", "prepared", "changelog-only"].includes(
      manifestEntry.status,
    )
  ) {
    errors.push(`${label}: invalid status "${manifestEntry.status}"`);
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(manifestEntry.date || "")) {
    errors.push(`${label}: invalid date "${manifestEntry.date}"`);
  }
  if (
    !manifestEntry.sourceRevision ||
    typeof manifestEntry.sourceRevision !== "string"
  ) {
    errors.push(`${label}: sourceRevision is required`);
  }
  if (
    !manifestEntry.generatedAt ||
    Number.isNaN(Date.parse(manifestEntry.generatedAt))
  ) {
    errors.push(`${label}: generatedAt must be an ISO timestamp`);
  }
  if (manifestEntry.previousVersion) {
    const previous = parseSemver(manifestEntry.previousVersion);
    if (!previous) {
      errors.push(`${label}: invalid previousVersion`);
    } else if (compareSemver(version, manifestEntry.previousVersion) <= 0) {
      errors.push(`${label}: version must be greater than previousVersion`);
    }
  }
  if (manifestEntry.compareUrl) {
    if (
      typeof manifestEntry.compareUrl !== "string" ||
      !manifestEntry.compareUrl.startsWith(`${REPO_URL}/compare/`)
    ) {
      errors.push(`${label}: compareUrl must point to ${REPO_URL}/compare/`);
    }
  }
  if (manifestEntry.githubReleaseUrl) {
    if (
      typeof manifestEntry.githubReleaseUrl !== "string" ||
      !manifestEntry.githubReleaseUrl.startsWith(`${REPO_URL}/releases/tag/`)
    ) {
      errors.push(
        `${label}: githubReleaseUrl must point to ${REPO_URL}/releases/tag/`,
      );
    }
  }
  const changelog = fs.existsSync(path.join(root, "CHANGELOG.md"))
    ? fs.readFileSync(path.join(root, "CHANGELOG.md"), "utf8")
    : "";
  const escaped = version.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!new RegExp(`^## \\[${escaped}\\]`, "m").test(changelog)) {
    errors.push(`${label}: CHANGELOG.md is missing section for v${version}`);
  } else if (
    manifestEntry.status === "prepared" &&
    !new RegExp(
      `^## \\[${escaped}\\][^\\n]*\\n[\\s\\S]*?release-notes\\.en\\.md`,
      "m",
    ).test(changelog)
  ) {
    errors.push(
      `${label}: prepared CHANGELOG section must link versioned release notes`,
    );
  }
  if (manifestEntry.notesStatus === "changelog-only") {
    if (
      Array.isArray(manifestEntry.availableLanguages) &&
      manifestEntry.availableLanguages.length > 0
    ) {
      errors.push(
        `${label}: changelog-only release must not declare availableLanguages`,
      );
    }
    if (manifestEntry.translationPending?.length) {
      errors.push(`${label}: changelog-only release has translation pending`);
    }
    return;
  }
  if (!Array.isArray(manifestEntry.availableLanguages)) {
    errors.push(`${label}: availableLanguages must be an array`);
    return;
  }
  for (const locale of LOCALES) {
    if (!manifestEntry.availableLanguages.includes(locale)) {
      errors.push(`${label}: availableLanguages must include ${locale}`);
    }
  }
  for (const locale of manifestEntry.availableLanguages) {
    if (!LOCALES.includes(locale)) {
      errors.push(`${label}: unsupported locale "${locale}"`);
      continue;
    }
    const document = manifestEntry.documents?.[locale];
    if (!document) {
      errors.push(`${label}: missing documents entry for ${locale}`);
      continue;
    }
    validateDocument({
      root,
      entry: manifestEntry,
      locale,
      document,
      errors,
      warnings,
      requireZeroPending,
    });
  }
  const bodies = {};
  for (const locale of LOCALES) {
    const document = manifestEntry.documents?.[locale];
    if (!document) continue;
    const absolute = path.join(root, document.published);
    if (!fs.existsSync(absolute)) continue;
    const parsedDoc = parseFrontmatter(fs.readFileSync(absolute, "utf8"));
    bodies[locale] = parsedDoc.body;
    if (!/^#\s+/.test(parsedDoc.body.trim())) {
      errors.push(`${label}: ${locale} release notes missing H1 title`);
    }
  }
  if (bodies.en && bodies["pt-BR"]) {
    const enH2 = countHeadings(bodies.en, 2);
    const ptH2 = countHeadings(bodies["pt-BR"], 2);
    if (enH2 !== ptH2) {
      errors.push(
        `${label}: bilingual H2 parity mismatch (en=${enH2}, pt-BR=${ptH2})`,
      );
    }
    const enBullets = countBullets(bodies.en);
    const ptBullets = countBullets(bodies["pt-BR"]);
    if (enBullets !== ptBullets) {
      errors.push(
        `${label}: bilingual bullet parity mismatch (en=${enBullets}, pt-BR=${ptBullets})`,
      );
    }
    if (countHeadings(bodies.en, 3) !== countHeadings(bodies["pt-BR"], 3)) {
      errors.push(`${label}: bilingual H3 parity mismatch`);
    }
  }
  const pending = Array.isArray(manifestEntry.translationPending)
    ? manifestEntry.translationPending
    : [];
  if (pending.length > 0) {
    const message = `${label}: ${pending.length} translation item(s) pending before publication`;
    if (manifestEntry.releaseType === "stable" || requireZeroPending) {
      errors.push(message);
    } else {
      warnings.push(message);
    }
  }
  if (
    !manifestEntry.knownLimitations ||
    typeof manifestEntry.knownLimitations !== "object"
  ) {
    errors.push(`${label}: knownLimitations metadata is required`);
  } else {
    for (const locale of LOCALES) {
      if (!Array.isArray(manifestEntry.knownLimitations[locale])) {
        errors.push(`${label}: knownLimitations.${locale} must be an array`);
      }
    }
  }
  if (
    manifestEntry.changeCount !== null &&
    manifestEntry.changeCount !== undefined &&
    (!Number.isInteger(manifestEntry.changeCount) ||
      manifestEntry.changeCount < 0)
  ) {
    errors.push(`${label}: changeCount must be a non-negative integer`);
  }
}

export function validateReleaseDocs({
  root = process.cwd(),
  version = null,
  tag = null,
  checkCatalog = true,
  requireZeroPending = false,
  verifyTagRef = false,
} = {}) {
  const errors = [];
  const warnings = [];
  const manifestFile = path.join(root, MANIFEST_PATH);
  if (!fs.existsSync(manifestFile)) {
    return {
      ok: false,
      errors: [`Missing release manifest: ${MANIFEST_PATH}`],
      warnings,
      manifest: null,
      entry: null,
    };
  }
  let manifest;
  try {
    manifest = loadManifest(root);
  } catch (error) {
    return {
      ok: false,
      errors: [
        `Invalid release manifest: ${error instanceof Error ? error.message : String(error)}`,
      ],
      warnings,
      manifest: null,
      entry: null,
    };
  }
  const manifestRaw = fs.readFileSync(manifestFile, "utf8");
  checkSecrets(MANIFEST_PATH, manifestRaw, errors);
  if (manifest.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    errors.push(
      `Manifest schemaVersion must be ${MANIFEST_SCHEMA_VERSION} (got ${manifest.schemaVersion})`,
    );
  }
  if (!manifest.generatorVersion) {
    errors.push("Manifest generatorVersion is required");
  }
  if (!Array.isArray(manifest.releases) || manifest.releases.length === 0) {
    errors.push("Manifest must contain at least one release");
    return { ok: false, errors, warnings, manifest, entry: null };
  }
  const seen = new Set();
  let previousVersion = null;
  for (const entry of manifest.releases) {
    if (!entry || typeof entry !== "object" || !entry.version) {
      errors.push("Manifest contains a release without version");
      continue;
    }
    if (seen.has(entry.version)) {
      errors.push(`v${entry.version}: duplicate release entry in manifest`);
      continue;
    }
    seen.add(entry.version);
    if (previousVersion) {
      try {
        if (compareSemver(entry.version, previousVersion) >= 0) {
          errors.push(
            `Manifest releases must be sorted in descending SemVer order (${entry.version} after ${previousVersion})`,
          );
        }
      } catch {
        errors.push(`v${entry.version}: invalid SemVer ordering`);
      }
    }
    previousVersion = entry.version;
    validateReleaseEntry({
      root,
      manifestEntry: entry,
      errors,
      warnings,
      checkCatalog,
      requireZeroPending,
    });
  }
  const sorted = [...manifest.releases].sort((a, b) => {
    try {
      return compareSemver(b.version, a.version);
    } catch {
      return 0;
    }
  });
  const latest = sorted[0];
  const rootPkgPath = path.join(root, "package.json");
  if (fs.existsSync(rootPkgPath) && latest) {
    const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
    if (rootPkg.version !== latest.version) {
      errors.push(
        `package.json version ${rootPkg.version} must match latest manifest release ${latest.version}`,
      );
    }
  }
  for (const [file, locale] of [
    ["README.md", "en"],
    ["README.pt-BR.md", "pt-BR"],
  ]) {
    const readmePath = path.join(root, file);
    if (!fs.existsSync(readmePath)) {
      errors.push(`Missing ${file}`);
      continue;
    }
    const content = fs.readFileSync(readmePath, "utf8");
    const start = content.indexOf(README_VERSION_START);
    const end = content.indexOf(README_VERSION_END);
    if (start === -1 || end === -1 || end < start) {
      errors.push(`${file}: missing release-current markers`);
    } else if (latest) {
      const block = content.slice(start, end + README_VERSION_END.length);
      if (!block.includes(`v${latest.version}`)) {
        errors.push(
          `${file}: release-current block does not reference latest v${latest.version}`,
        );
      }
      checkSecrets(`${file} release block`, block, errors);
    }
  }
  const releaseIndexPath = path.join(root, RELEASE_INDEX_PATH);
  if (!fs.existsSync(releaseIndexPath)) {
    errors.push(`Missing ${RELEASE_INDEX_PATH}`);
  } else {
    const content = fs.readFileSync(releaseIndexPath, "utf8");
    const start = content.indexOf(RELEASE_INDEX_START);
    const end = content.indexOf(RELEASE_INDEX_END);
    if (start === -1 || end === -1 || end < start) {
      errors.push(`${RELEASE_INDEX_PATH}: missing release-index markers`);
    } else {
      const normalizeTable = (value) =>
        value
          .trim()
          .split(/\r?\n/)
          .map((line) =>
            line
              .trim()
              .replace(/^\|/, "")
              .replace(/\|$/, "")
              .split("|")
              .map((cell) => {
                const trimmed = cell.trim();
                return /^:?-{3,}:?$/.test(trimmed) ? "---" : trimmed;
              })
              .join(" | "),
          )
          .join("\n");
      const actual = content
        .slice(start + RELEASE_INDEX_START.length, end)
        .trim();
      const expected = renderReleaseIndexTable(manifest).trim();
      if (normalizeTable(actual) !== normalizeTable(expected)) {
        errors.push(
          `${RELEASE_INDEX_PATH}: generated release index is stale; run release:docs:generate or restore deterministic output`,
        );
      }
    }
  }
  let selectedEntry = latest;
  if (version) {
    selectedEntry =
      manifest.releases.find((entry) => entry.version === version) || null;
    if (!selectedEntry) {
      errors.push(`Manifest does not contain release v${version}`);
    }
  }
  if (tag) {
    const expectedTag = `v${selectedEntry?.version || version || ""}`;
    if (!/^v\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(tag)) {
      errors.push(`Invalid release tag format: ${tag}`);
    }
    if (selectedEntry && tag !== expectedTag) {
      errors.push(
        `Tag/version mismatch: tag ${tag} does not match manifest version ${selectedEntry.version}`,
      );
    }
    if (verifyTagRef) {
      try {
        const tagSha = execFileSync(
          "git",
          ["rev-parse", `refs/tags/${tag}^{commit}`],
          { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] },
        ).trim();
        const headSha = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();
        if (tagSha !== headSha) {
          errors.push(
            `Tag ${tag} points to ${tagSha}, but checked out commit is ${headSha}`,
          );
        }
      } catch {
        errors.push(`Tag ${tag} does not exist in the repository`);
      }
    }
  }
  if (checkCatalog) {
    const catalogPath = path.join(
      root,
      "apps/web/src/docs/generated/docs-catalog.json",
    );
    if (!fs.existsSync(catalogPath)) {
      errors.push("Missing generated docs catalog");
    } else {
      const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
      const whatsNew = catalog
        .filter((entry) => entry.category === "whats-new" && entry.release)
        .sort((a, b) => Number(a.order) - Number(b.order));
      for (const entry of manifest.releases) {
        if (entry.notesStatus === "changelog-only") continue;
        for (const locale of entry.availableLanguages || []) {
          const slug = `release-notes-v${entry.version}`;
          const catalogEntry = catalog.find(
            (item) => item.locale === locale && item.slug === slug,
          );
          if (!catalogEntry) {
            errors.push(
              `Documentation portal catalog is missing ${locale} ${slug}`,
            );
            continue;
          }
          if (catalogEntry.release?.version !== entry.version) {
            errors.push(
              `Documentation portal catalog metadata mismatch for ${locale} ${slug}`,
            );
          }
          if (catalogEntry.release?.status !== entry.status) {
            errors.push(
              `Documentation portal release status mismatch for ${locale} ${slug}`,
            );
          }
        }
      }
      for (let index = 1; index < whatsNew.length; index += 1) {
        const previous = whatsNew[index - 1];
        const current = whatsNew[index];
        if (
          previous.locale === current.locale &&
          compareSemver(previous.release.version, current.release.version) < 0
        ) {
          errors.push(
            `Documentation portal release ordering is not SemVer descending (${previous.locale})`,
          );
        }
      }
    }
  }
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    manifest,
    entry: selectedEntry,
  };
}

export function extractReleaseNotesBody(root, entry, locale = "en") {
  const document = entry?.documents?.[locale] || entry?.documents?.en;
  if (!document?.published) return "";
  const absolute = path.join(root, document.published);
  if (!fs.existsSync(absolute)) return "";
  return stripFrontmatter(fs.readFileSync(absolute, "utf8")).trimEnd() + "\n";
}

function parseArgs(argv) {
  const args = {
    root: process.cwd(),
    version: "",
    tag: "",
    notesPath: "",
    notesLocale: "en",
    emitGithubOutput: false,
    requireZeroPending: false,
    verifyTagRef: false,
    checkCatalog: true,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--root") args.root = path.resolve(argv[++index] || ".");
    else if (token === "--version") args.version = argv[++index] || "";
    else if (token === "--tag") args.tag = argv[++index] || "";
    else if (token === "--notes-path") args.notesPath = argv[++index] || "";
    else if (token === "--notes-locale")
      args.notesLocale = argv[++index] || "en";
    else if (token === "--emit-github-output") args.emitGithubOutput = true;
    else if (token === "--require-zero-pending") args.requireZeroPending = true;
    else if (token === "--verify-tag-ref") args.verifyTagRef = true;
    else if (token === "--no-catalog") args.checkCatalog = false;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/release/validate-release-docs.mjs [--version X.Y.Z] [--tag vX.Y.Z] [--notes-path file] [--emit-github-output] [--require-zero-pending] [--verify-tag-ref] [--root dir]",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }
  return args;
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  try {
    const args = parseArgs(process.argv.slice(2));
    const version =
      args.version || (args.tag ? args.tag.replace(/^v/, "") : null);
    const result = validateReleaseDocs({
      root: args.root,
      version,
      tag: args.tag || null,
      checkCatalog: args.checkCatalog,
      requireZeroPending: args.requireZeroPending,
      verifyTagRef: args.verifyTagRef,
    });
    for (const warning of result.warnings) {
      console.warn(`[release-docs:warn] ${warning}`);
    }
    if (!result.ok) {
      for (const error of result.errors) {
        console.error(`[release-docs:error] ${error}`);
      }
      process.exit(1);
    }
    if (args.notesPath && result.entry) {
      const notes = extractReleaseNotesBody(
        args.root,
        result.entry,
        args.notesLocale,
      );
      if (!notes.trim()) {
        throw new Error(
          `Release notes body for v${result.entry.version} (${args.notesLocale}) is empty`,
        );
      }
      fs.mkdirSync(path.dirname(path.resolve(args.notesPath)), {
        recursive: true,
      });
      fs.writeFileSync(args.notesPath, notes, "utf8");
    }
    if (args.emitGithubOutput && result.entry) {
      let headSha = "";
      try {
        headSha = execFileSync("git", ["rev-parse", "HEAD"], {
          cwd: args.root,
          encoding: "utf8",
          stdio: ["ignore", "pipe", "pipe"],
        }).trim();
      } catch {
        headSha = "";
      }
      const lines = [
        "should_release=true",
        `version=${result.entry.version}`,
        `tag=v${result.entry.version}`,
        "has_notes=true",
        `is_prerelease=${result.entry.isPrerelease}`,
        `head_sha=${headSha}`,
      ];
      if (process.env.GITHUB_OUTPUT) {
        fs.appendFileSync(process.env.GITHUB_OUTPUT, `${lines.join("\n")}\n`);
      }
      console.log(lines.join("\n"));
    }
    console.log(
      JSON.stringify(
        {
          ok: true,
          version: result.entry?.version || null,
          status: result.entry?.status || null,
          releases: result.manifest.releases.length,
          warnings: result.warnings,
        },
        null,
        2,
      ),
    );
  } catch (error) {
    console.error(
      `[release-docs:error] ${error instanceof Error ? error.message : String(error)}`,
    );
    process.exit(1);
  }
}
