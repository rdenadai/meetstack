#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

function compareReleaseVersions(a, b) {
  const parse = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(value);
    if (!match) return null;
    return {
      numbers: [Number(match[1]), Number(match[2]), Number(match[3])],
      prerelease: match[4] ? match[4].split(".") : [],
    };
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return a.localeCompare(b, "en");
  for (let index = 0; index < 3; index += 1) {
    if (left.numbers[index] !== right.numbers[index]) {
      return left.numbers[index] > right.numbers[index] ? 1 : -1;
    }
  }
  if (!left.prerelease.length && !right.prerelease.length) return 0;
  if (!left.prerelease.length) return 1;
  if (!right.prerelease.length) return -1;
  const max = Math.max(left.prerelease.length, right.prerelease.length);
  for (let index = 0; index < max; index += 1) {
    const l = left.prerelease[index];
    const r = right.prerelease[index];
    if (l === undefined) return -1;
    if (r === undefined) return 1;
    if (l === r) continue;
    const ln = /^\d+$/.test(l);
    const rn = /^\d+$/.test(r);
    if (ln && rn) return Number(l) > Number(r) ? 1 : -1;
    if (ln) return -1;
    if (rn) return 1;
    return l > r ? 1 : -1;
  }
  return 0;
}

export function resolveRoot(base = process.cwd()) {
  return fs.existsSync(path.join(base, "docs"))
    ? base
    : path.resolve(base, "../..");
}

function frontmatter(source) {
  const match = source.match(/^---\n([\s\S]*?)\n---\n?/);
  if (!match) return { values: {}, body: source };
  const values = {};
  for (const line of match[1].split("\n")) {
    const parsed = line.match(/^([\w-]+):\s*(.*)$/);
    if (parsed) values[parsed[1]] = parsed[2].replace(/^['"]|['"]$/g, "");
  }
  return { values, body: source.slice(match[0].length) };
}

const tokenise = (value) =>
  String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

const slugifyHeading = (text) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[`*_]/g, "")
    .replace(/[^\w\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-");

function readReleaseManifest(root) {
  const manifestPath = path.join(
    root,
    "docs",
    "releases",
    "releases-manifest.json",
  );
  if (!fs.existsSync(manifestPath)) return null;
  try {
    return JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  } catch {
    return null;
  }
}

function releaseMetadata(entry, locale) {
  return {
    version: entry.version,
    previousVersion: entry.previousVersion || null,
    releaseType: entry.releaseType || "stable",
    isPrerelease: Boolean(entry.isPrerelease),
    status: entry.status || "prepared",
    date: entry.date || null,
    generatedAt: entry.generatedAt || null,
    sourceRevision: entry.sourceRevision || null,
    compareUrl: entry.compareUrl || null,
    githubReleaseUrl: entry.githubReleaseUrl || null,
    availableLanguages: entry.availableLanguages || [],
    knownLimitations: entry.knownLimitations?.[locale] || [],
    translationPending: Array.isArray(entry.translationPending)
      ? entry.translationPending.length
      : 0,
  };
}

export function buildDocsIndex({ root = resolveRoot(), write = true } = {}) {
  const locales = ["pt-BR", "en"];
  const published = path.join(root, "docs", "published");
  const output = path.join(root, "apps", "web", "src", "docs", "generated");
  const manifest = readReleaseManifest(root);
  const releaseEntries = manifest?.releases || [];
  const files = locales.flatMap((locale) => {
    const dir = path.join(published, locale);
    if (!fs.existsSync(dir)) return [];
    return fs
      .readdirSync(dir)
      .filter((name) => name.endsWith(".md"))
      .map((name) => ({
        locale,
        name,
        file: path.join(dir, name),
      }));
  });
  const records = files.map(({ locale, name, file }) => {
    const source = fs.readFileSync(file, "utf8");
    const parsed = frontmatter(source);
    const headingSource = parsed.body.replace(/```[\s\S]*?```/g, "");
    const used = new Map();
    const headings = [...headingSource.matchAll(/^(#{2,3})\s+(.+)$/gm)].map(
      (m) => {
        const text = m[2]
          .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
          .replace(/[`*_]/g, "")
          .trim();
        const base = slugifyHeading(text) || "section";
        const n = (used.get(base) || 0) + 1;
        used.set(base, n);
        return {
          id: n === 1 ? base : `${base}-${n}`,
          text,
          level: m[1].length,
        };
      },
    );
    const meta = parsed.values;
    const slug = meta.slug || name.replace(/\.md$/, "");
    const record = {
      ...meta,
      locale,
      slug,
      sourcePath: `docs/published/${locale}/${name}`,
      headings,
      content: parsed.body,
      tokens: tokenise(
        `${meta.title} ${meta.description} ${meta.keywords} ${parsed.body}`,
      ).join(" "),
    };
    const releaseEntry = releaseEntries.find(
      (entry) =>
        entry.notesStatus !== "changelog-only" &&
        `release-notes-v${entry.version}` === slug,
    );
    if (releaseEntry) {
      record.release = releaseMetadata(releaseEntry, locale);
      if (releaseEntry.isPrerelease) record.maturity = "prerelease";
    }
    return record;
  });
  const releaseRecords = records
    .filter((record) => record.category === "whats-new" && record.release)
    .sort((a, b) => {
      const localeCompare = String(a.locale).localeCompare(String(b.locale));
      if (localeCompare !== 0) return localeCompare;
      return compareReleaseVersions(b.release.version, a.release.version);
    });
  for (const locale of locales) {
    let order = 1;
    for (const record of releaseRecords.filter(
      (item) => item.locale === locale,
    )) {
      record.order = String(order);
      order += 1;
    }
  }
  const catalog = records.map(({ content, tokens, ...record }) => record);
  const catalogText = JSON.stringify(catalog, null, 2) + "\n";
  const searchTexts = Object.fromEntries(
    locales.map((locale) => [
      locale,
      JSON.stringify(
        records.filter((r) => r.locale === locale),
        null,
        2,
      ) + "\n",
    ]),
  );
  const outputs = {
    "docs-catalog.json": catalogText,
    "search-pt-BR.json": searchTexts["pt-BR"],
    "search-en.json": searchTexts.en,
  };
  const stale = [];
  if (write) {
    fs.mkdirSync(output, { recursive: true });
    for (const [name, content] of Object.entries(outputs)) {
      const target = path.join(output, name);
      const current = fs.existsSync(target)
        ? fs.readFileSync(target, "utf8")
        : null;
      if (current !== content) fs.writeFileSync(target, content, "utf8");
    }
  } else {
    for (const [name, content] of Object.entries(outputs)) {
      const target = path.join(output, name);
      const current = fs.existsSync(target)
        ? fs.readFileSync(target, "utf8")
        : null;
      if (current !== content) stale.push(path.relative(root, target));
    }
  }
  return { records, catalog, outputs, stale, releaseEntries };
}

const isMain =
  process.argv[1] &&
  path.resolve(process.argv[1]) ===
    path.resolve(fileURLToPath(import.meta.url));

if (isMain) {
  const check = process.argv.includes("--check");
  const root = resolveRoot();
  const result = buildDocsIndex({ root, write: !check });
  if (check) {
    if (result.stale.length) {
      console.error(
        `Documentation index is stale (${result.stale.join(", ")}). Run pnpm docs:index.`,
      );
      process.exit(1);
    }
    console.log(
      `Documentation index is current: ${result.records.length} records verified.`,
    );
  } else {
    console.log(`Generated ${result.records.length} documentation records.`);
  }
}
