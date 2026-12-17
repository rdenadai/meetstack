#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";

const LOCALES_ROOT = path.resolve(
  process.cwd(),
  "apps",
  "web",
  "src",
  "i18n",
  "locales",
);
const BASE_LANG = "pt-BR";

/**
 * Flatten nested JSON object keys into dot-notation paths.
 * @param {unknown} obj
 * @param {string} prefix
 * @returns {string[]}
 */
function flattenKeys(obj, prefix = "") {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) {
    return prefix ? [prefix] : [];
  }
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const next = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, next));
    } else {
      keys.push(next);
    }
  }
  return keys.sort();
}

const baseDir = path.join(LOCALES_ROOT, BASE_LANG);

if (!fs.existsSync(baseDir)) {
  console.error(`Missing base locale directory ${baseDir}.`);
  process.exit(1);
}

const listJson = (dir) =>
  fs
    .readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();

const targetLangs = fs
  .readdirSync(LOCALES_ROOT, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && entry.name !== BASE_LANG)
  .map((entry) => entry.name)
  .sort();

if (targetLangs.length === 0) {
  console.error(`No target locale directories found under ${LOCALES_ROOT}.`);
  process.exit(1);
}

const readKeys = (filePath) =>
  new Set(flattenKeys(JSON.parse(fs.readFileSync(filePath, "utf8"))));

const baseFiles = listJson(baseDir);
const baseKeysByFile = new Map(
  baseFiles.map((file) => [file, readKeys(path.join(baseDir, file))]),
);
const totalKeys = [...baseKeysByFile.values()].reduce(
  (sum, keys) => sum + keys.size,
  0,
);
let errors = 0;

for (const targetLang of targetLangs) {
  const targetDir = path.join(LOCALES_ROOT, targetLang);
  const allFiles = Array.from(
    new Set([...baseFiles, ...listJson(targetDir)]),
  ).sort();

  for (const file of allFiles) {
    const targetPath = path.join(targetDir, file);

    if (!baseKeysByFile.has(file)) {
      console.error(`[i18n] Missing ${BASE_LANG}/${file}`);
      errors++;
      continue;
    }
    if (!fs.existsSync(targetPath)) {
      console.error(`[i18n] Missing ${targetLang}/${file}`);
      errors++;
      continue;
    }

    const baseKeys = baseKeysByFile.get(file);
    const targetKeys = readKeys(targetPath);

    const missingInTarget = [...baseKeys].filter((k) => !targetKeys.has(k));
    const missingInBase = [...targetKeys].filter((k) => !baseKeys.has(k));

    if (missingInTarget.length > 0) {
      console.error(
        `[i18n] ${file}: missing in ${targetLang} (${missingInTarget.length}): ${missingInTarget.join(", ")}`,
      );
      errors += missingInTarget.length;
    }
    if (missingInBase.length > 0) {
      console.error(
        `[i18n] ${file}: missing in ${BASE_LANG} (${missingInBase.length}): ${missingInBase.join(", ")}`,
      );
      errors += missingInBase.length;
    }
  }
}

if (errors > 0) {
  console.error(`i18n parity check FAILED with ${errors} discrepancy(ies).`);
  process.exit(1);
}

console.log(
  `i18n parity check PASSED: ${baseFiles.length} namespaces, ${totalKeys} keys matched across ${BASE_LANG} and ${targetLangs.join(", ")}.`,
);
