import fs from "node:fs";
import path from "node:path";
import { validateReadmeParity } from "./validate-readme-parity.mjs";

const ROOT = process.cwd();
const PUBLISHED_DIR = path.join(ROOT, "docs", "published");
const GENERATED_DIR = path.join(
  ROOT,
  "apps",
  "web",
  "src",
  "docs",
  "generated",
);
const MANIFEST_PATH = path.join(
  ROOT,
  "docs",
  "releases",
  "releases-manifest.json",
);
const LANGS = ["pt-BR", "en"];

const REQUIRED_SLUGS = [
  "overview",
  "quickstart-installation",
  "first-event-and-roles",
  "live-presentations",
  "live-raffle",
  "live-quiz",
  "word-cloud",
  "mascot-racer",
  "workspace-iam-rbac",
  "settings-modules-themes",
  "crm-guide",
  "architecture-overview",
  "deployment-docker-network",
  "persistence-backup-recovery",
  "upgrade-rollback-troubleshooting",
  "capacity-and-limitations",
  "developer-guide",
];

const LEGACY_REDIRECTS = new Set(["live-interactions", "infrastructure-dr"]);
const REQUIRED_FRONTMATTER = [
  "id",
  "title",
  "description",
  "category",
  "order",
  "locale",
  "slug",
  "visibility",
];

const SECRET_PATTERNS = [
  /ghp_[A-Za-z0-9]{20,}/,
  /sk-[A-Za-z0-9]{20,}/,
  /AKIA[0-9A-Z]{16}/,
  /-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/,
];

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const fm = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const val = line
      .slice(idx + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    fm[key] = val;
  }
  return fm;
}

function readReleaseManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) return null;
  return JSON.parse(fs.readFileSync(MANIFEST_PATH, "utf8"));
}

let errors = 0;

const manifest = readReleaseManifest();
const manifestVersions = new Set(
  (manifest?.releases || [])
    .filter((entry) => entry.notesStatus !== "changelog-only")
    .map((entry) => entry.version),
);

const localeFiles = {};
const allowedSlugs = new Set([
  ...REQUIRED_SLUGS,
  ...LEGACY_REDIRECTS,
  ...[...manifestVersions].map((version) => `release-notes-v${version}`),
]);

for (const lang of LANGS) {
  const dir = path.join(PUBLISHED_DIR, lang);
  if (!fs.existsSync(dir)) {
    console.error(`Missing published docs directory: ${dir}`);
    errors++;
    localeFiles[lang] = [];
    continue;
  }
  localeFiles[lang] = fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".md"))
    .sort();
  for (const name of localeFiles[lang]) {
    const raw = fs.readFileSync(path.join(dir, name), "utf8");
    const fm = parseFrontmatter(raw);
    if (fm?.slug) allowedSlugs.add(fm.slug);
  }
}

for (const lang of LANGS) {
  const dir = path.join(PUBLISHED_DIR, lang);
  if (!fs.existsSync(dir)) continue;
  const seenIds = new Set();
  const seenSlugs = new Set();
  const files = localeFiles[lang];

  for (const slug of REQUIRED_SLUGS) {
    if (!files.includes(`${slug}.md`)) {
      console.error(`Missing required published doc: ${lang}/${slug}.md`);
      errors++;
    }
  }

  for (const name of files) {
    const fullPath = path.join(dir, name);
    const raw = fs.readFileSync(fullPath, "utf8");
    const fm = parseFrontmatter(raw);
    if (!fm) {
      console.error(`Missing YAML frontmatter in ${lang}/${name}`);
      errors++;
      continue;
    }
    for (const field of REQUIRED_FRONTMATTER) {
      if (!fm[field]) {
        console.error(`Missing frontmatter "${field}" in ${lang}/${name}`);
        errors++;
      }
    }
    if (/[`]|\*\*/.test(fm.description || "")) {
      console.error(`Raw Markdown in frontmatter description ${lang}/${name}`);
      errors++;
    }
    if (fm.visibility && fm.visibility !== "public") {
      console.error(`Non-public visibility in published doc ${lang}/${name}`);
      errors++;
    }
    if (fm.locale && fm.locale !== lang) {
      console.error(`Locale mismatch in published doc ${lang}/${name}`);
      errors++;
    }
    if (fm.id) {
      if (seenIds.has(fm.id)) {
        console.error(`Duplicate doc id "${fm.id}" in ${lang}`);
        errors++;
      }
      seenIds.add(fm.id);
    }
    if (fm.slug) {
      if (seenSlugs.has(fm.slug)) {
        console.error(`Duplicate doc slug "${fm.slug}" in ${lang}`);
        errors++;
      }
      seenSlugs.add(fm.slug);
    }

    const docLinkRegex = /\(\?doc=([a-z0-9-]+)(?:#[^)]*)?\)/gi;
    let m;
    while ((m = docLinkRegex.exec(raw)) !== null) {
      if (!allowedSlugs.has(m[1])) {
        console.error(`Broken internal ?doc=${m[1]} link in ${lang}/${name}`);
        errors++;
      }
    }

    const releaseMatch = /^release-notes-v(.+)\.md$/.exec(name);
    if (releaseMatch && !manifestVersions.has(releaseMatch[1])) {
      console.error(
        `Published release notes ${lang}/${name} has no versioned manifest entry`,
      );
      errors++;
    }

    const bodyWithoutHead = raw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    if (
      /^sourcePath:\s*/m.test(bodyWithoutHead) ||
      /^visibility:\s*/m.test(bodyWithoutHead)
    ) {
      console.error(
        `Orphaned/duplicate frontmatter in body of ${lang}/${name}`,
      );
      errors++;
    }
    for (const pattern of SECRET_PATTERNS) {
      if (pattern.test(raw)) {
        console.error(`Potential secret matched in ${lang}/${name}`);
        errors++;
      }
    }
  }

  for (const entry of fs.readdirSync(dir)) {
    if (/agent|claude|internal|secret/i.test(entry)) {
      console.error(`Forbidden internal file in published docs: ${entry}`);
      errors++;
    }
  }
}

for (const entry of manifest?.releases || []) {
  if (entry.notesStatus === "changelog-only") continue;
  for (const lang of LANGS) {
    if (!entry.availableLanguages?.includes(lang)) continue;
    const expected = `release-notes-v${entry.version}.md`;
    if (!localeFiles[lang]?.includes(expected)) {
      console.error(
        `Missing published release notes for manifest v${entry.version} (${lang}/${expected})`,
      );
      errors++;
    }
  }
}

for (const genFile of [
  "docs-catalog.json",
  "search-pt-BR.json",
  "search-en.json",
]) {
  if (!fs.existsSync(path.join(GENERATED_DIR, genFile))) {
    console.error(`Missing generated docs artifact: ${genFile}`);
    errors++;
  }
}

const parity = validateReadmeParity();
if (!parity.ok) {
  for (const err of parity.errors) {
    console.error(`[readme-parity] ${err}`);
    errors++;
  }
}

if (errors > 0) {
  console.error(`Documentation validation failed with ${errors} error(s).`);
  process.exit(1);
}

console.log(
  `Documentation validation passed: ${localeFiles.en.length} EN and ${localeFiles["pt-BR"].length} PT-BR docs verified + release manifest links + generated index + README bilingual parity OK.`,
);
