#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { buildDocsIndex } from "../build-docs-index.mjs";
import {
  MANIFEST_PATH,
  RELEASE_INDEX_PATH,
  ReleaseDocsError,
  loadManifest,
  updateReadmeVersionBlock,
  updateReleaseIndexContent,
} from "./generate-release-docs.mjs";

export function syncReleasePublication({
  root = process.cwd(),
  version,
  dryRun = false,
}) {
  if (!version) {
    throw new ReleaseDocsError(
      "VERSION_REQUIRED",
      "--version is required to synchronize publication metadata.",
    );
  }
  const manifest = loadManifest(root);
  const entry = manifest.releases.find((item) => item.version === version);
  if (!entry) {
    throw new ReleaseDocsError(
      "RELEASE_NOT_FOUND",
      `Release v${version} is not present in ${MANIFEST_PATH}.`,
    );
  }
  if (entry.status === "published") {
    return { changed: false, files: [], version };
  }
  if (!["prepared", "candidate"].includes(entry.status)) {
    throw new ReleaseDocsError(
      "INVALID_TRANSITION",
      `Release v${version} with status "${entry.status}" cannot be marked published.`,
    );
  }
  entry.status = "published";
  manifest.releases.sort((a, b) => {
    const parse = (value) => {
      const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(value);
      return match
        ? {
            numbers: match.slice(1, 4).map(Number),
            pre: match[4] ? match[4].split(".") : [],
          }
        : null;
    };
    const left = parse(a.version);
    const right = parse(b.version);
    if (!left || !right) return 0;
    for (let i = 0; i < 3; i += 1) {
      if (left.numbers[i] !== right.numbers[i])
        return right.numbers[i] - left.numbers[i];
    }
    if (!left.pre.length && !right.pre.length) return 0;
    if (!left.pre.length) return -1;
    if (!right.pre.length) return 1;
    return right.pre.join(".").localeCompare(left.pre.join("."), "en");
  });
  const files = {};
  files[MANIFEST_PATH] = JSON.stringify(manifest, null, 2) + "\n";
  const releaseIndexPath = path.join(root, RELEASE_INDEX_PATH);
  if (fs.existsSync(releaseIndexPath)) {
    files[RELEASE_INDEX_PATH] = updateReleaseIndexContent(
      fs.readFileSync(releaseIndexPath, "utf8"),
      manifest,
    );
  }
  const latest = manifest.releases[0];
  for (const [file, locale] of [
    ["README.md", "en"],
    ["README.pt-BR.md", "pt-BR"],
  ]) {
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute)) continue;
    files[file] = updateReadmeVersionBlock(
      fs.readFileSync(absolute, "utf8"),
      latest,
      locale,
    );
  }
  const changed = [];
  if (dryRun) {
    for (const [relative, content] of Object.entries(files)) {
      const absolute = path.join(root, relative);
      if (
        !fs.existsSync(absolute) ||
        fs.readFileSync(absolute, "utf8") !== content
      )
        changed.push(relative);
    }
    const preview = buildDocsIndex({ root, write: false });
    changed.push(...preview.stale);
    return {
      changed: changed.length > 0,
      files: changed,
      version,
      dryRun: true,
    };
  }
  for (const [relative, content] of Object.entries(files)) {
    const absolute = path.join(root, relative);
    if (
      !fs.existsSync(absolute) ||
      fs.readFileSync(absolute, "utf8") !== content
    ) {
      fs.mkdirSync(path.dirname(absolute), { recursive: true });
      fs.writeFileSync(absolute, content, "utf8");
      changed.push(relative);
    }
  }
  const built = buildDocsIndex({ root, write: true });
  const expected = Object.entries(built.outputs).map(([name]) =>
    path.relative(root, path.join(root, "apps/web/src/docs/generated", name)),
  );
  changed.push(...expected);
  return { changed: true, files: [...new Set(changed)].sort(), version };
}

function parseArgs(argv) {
  const args = { root: process.cwd(), version: "", dryRun: false };
  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--") continue;
    if (token === "--root") args.root = path.resolve(argv[++index] || ".");
    else if (token === "--version") args.version = argv[++index] || "";
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/release/sync-release-publication.mjs --version <X.Y.Z> [--dry-run] [--root dir]",
      );
      process.exit(0);
    } else {
      throw new ReleaseDocsError(
        "UNKNOWN_ARGUMENT",
        `Unknown argument: ${token}`,
      );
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
    const result = syncReleasePublication(parseArgs(process.argv.slice(2)));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    const code = error instanceof ReleaseDocsError ? error.code : "ERROR";
    const message = error instanceof Error ? error.message : String(error);
    console.error(`[release-docs-sync:${code}] ${message}`);
    process.exit(1);
  }
}
