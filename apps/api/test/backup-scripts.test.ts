import { execFile } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

/**
 * Covers the failure paths of the Recovery Bundle v2.0.0 operational scripts
 * that run before any Docker interaction.
 */

const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../..",
);
const tsxBin = path.join(rootDir, "apps/api/node_modules/.bin/tsx");

type ScriptResult = {
  code: number;
  stdout: string;
  stderr: string;
};

type Env = Record<string, string | undefined>;

function runScript(
  script: string,
  env: Env = {},
  cwd = rootDir,
): Promise<ScriptResult> {
  const merged: NodeJS.ProcessEnv = { ...process.env };
  for (const [key, value] of Object.entries(env)) {
    if (value === undefined) delete merged[key];
    else merged[key] = value;
  }
  return new Promise((resolve) => {
    execFile(
      tsxBin,
      [path.join(rootDir, "scripts", script)],
      { cwd, env: merged, maxBuffer: 4 * 1024 * 1024 },
      (error, stdout, stderr) => {
        const code =
          error && typeof (error as { code?: unknown }).code === "number"
            ? (error as { code: number }).code
            : error
              ? 1
              : 0;
        resolve({ code, stdout, stderr });
      },
    );
  });
}

function sha256(content: string): string {
  return crypto.createHash("sha256").update(content).digest("hex");
}

let bundleDir: string;

beforeEach(async () => {
  bundleDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "meetstack-backup-scripts-"),
  );
});

afterEach(async () => {
  await fs.rm(bundleDir, { recursive: true, force: true });
});

async function writeBundleManifest(overrides: Record<string, unknown> = {}) {
  const manifest = {
    formatVersion: "2.0.0",
    backupId: "backup_test_v2",
    timestamp: "2026-12-14T00:00:00.000Z",
    database: { file: "database/meetstack.dump" },
    checksums: {},
    ...overrides,
  };
  await fs.writeFile(
    path.join(bundleDir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  await fs.writeFile(path.join(bundleDir, "checksums.sha256"), "");
}

describe("backup-verify script (Recovery Bundle v2.0.0)", () => {
  it("fails when manifest.json is missing", async () => {
    const result = await runScript("backup-verify.ts", {
      BACKUP_BUNDLE: bundleDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("manifest.json missing");
  });

  it("fails when formatVersion is incompatible", async () => {
    await writeBundleManifest({ formatVersion: "1.0.0" });

    const result = await runScript("backup-verify.ts", {
      BACKUP_BUNDLE: bundleDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("incompatible formatVersion");
  });

  it("fails when a referenced file checksum mismatches", async () => {
    const dumpRel = "database/meetstack.dump";
    const dumpPath = path.join(bundleDir, dumpRel);
    await fs.mkdir(path.dirname(dumpPath), { recursive: true });
    await fs.writeFile(dumpPath, "corrupted-dump");
    await writeBundleManifest({
      checksums: { [dumpRel]: sha256("original-dump") },
    });
    await fs.writeFile(
      path.join(bundleDir, "checksums.sha256"),
      `${sha256("original-dump")}  ${dumpRel}\n`,
    );

    const result = await runScript("backup-verify.ts", {
      BACKUP_BUNDLE: bundleDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`checksum mismatch: ${dumpRel}`);
  });

  it("fails when a referenced file is missing from disk", async () => {
    const dumpRel = "database/meetstack.dump";
    await writeBundleManifest({
      checksums: { [dumpRel]: sha256("original-dump") },
    });
    await fs.writeFile(
      path.join(bundleDir, "checksums.sha256"),
      `${sha256("original-dump")}  ${dumpRel}\n`,
    );

    const result = await runScript("backup-verify.ts", {
      BACKUP_BUNDLE: bundleDir,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`missing bundle file: ${dumpRel}`);
  });
});

describe("backup script (Recovery Bundle v2.0.0)", () => {
  it("refuses to operate on the main stack without CONFIRM_MAIN_STACK=sim", async () => {
    const result = await runScript("backup.ts", {
      BACKUP_DIR: bundleDir,
      COMPOSE_PROJECT: "meetstack",
      POSTGRES_CONTAINER: "meetstack-postgres",
      CONFIRM_MAIN_STACK: undefined,
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Refusing main stack");
  });
});

describe("restore script (Recovery Bundle v2.0.0)", () => {
  it("rejects non-numeric API_STATE_UID or API_STATE_GID before Docker interaction", async () => {
    await writeBundleManifest();
    const result = await runScript("restore.ts", {
      BACKUP_BUNDLE: bundleDir,
      ALLOW_TARGET_OVERWRITE: "1",
      API_STATE_UID: "root",
      API_STATE_GID: "1001",
    });

    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Invalid API_STATE_UID/API_STATE_GID");
  });

  it("does not use chmod -R 777 for local-state restoration", async () => {
    const restoreSource = await fs.readFile(
      path.join(rootDir, "scripts/restore.ts"),
      "utf8",
    );
    expect(restoreSource).not.toContain("777");
    expect(restoreSource).toContain("chown -R ${stateUid}:${stateGid} /target");
  });
});

describe("migrate-local-state script", () => {
  const storeFiles = [
    "features-state.json",
    "module-settings.json",
    "settings-state.json",
    "mascot-racer.json",
    "quizzes.json",
    "quiz-sessions.json",
    "word-clouds.json",
  ];

  it("migrates all 7 legacy stores safely, idempotently, and with minimal permissions", async () => {
    const legacyDir = path.join(bundleDir, "legacy");
    const targetDir = path.join(bundleDir, "target");
    await fs.mkdir(legacyDir, { recursive: true });
    for (const file of storeFiles) {
      await fs.writeFile(
        path.join(legacyDir, file),
        JSON.stringify({ store: file, migratedFrom: "v0.1.2" }),
      );
    }

    const first = await runScript("migrate-local-state.ts", {
      LEGACY_STATE_DIR: legacyDir,
      TARGET_STATE_DIR: targetDir,
    });
    expect(first.code).toBe(0);
    const firstReport = JSON.parse(first.stdout);
    expect(firstReport.stores).toHaveLength(7);
    for (const entry of firstReport.stores) {
      expect(entry.status).toBe("migrated");
      expect(entry.sourceSha256).toBe(entry.targetSha256);
    }

    const dirStat = await fs.stat(targetDir);
    expect(dirStat.mode & 0o777).toBe(0o700);
    for (const file of storeFiles) {
      const fileStat = await fs.stat(path.join(targetDir, file));
      expect(fileStat.mode & 0o777).toBe(0o600);
      // Source remains intact
      expect(await fs.readFile(path.join(legacyDir, file), "utf8")).toContain(
        file,
      );
    }

    // Second run must be idempotent
    const second = await runScript("migrate-local-state.ts", {
      LEGACY_STATE_DIR: legacyDir,
      TARGET_STATE_DIR: targetDir,
    });
    expect(second.code).toBe(0);
    const secondReport = JSON.parse(second.stdout);
    for (const entry of secondReport.stores) {
      expect(entry.status).toBe("already_migrated");
    }
  });

  it("detects conflicts without overwriting existing target files", async () => {
    const legacyDir = path.join(bundleDir, "legacy-conflict");
    const targetDir = path.join(bundleDir, "target-conflict");
    await fs.mkdir(legacyDir, { recursive: true });
    await fs.mkdir(targetDir, { recursive: true });
    await fs.writeFile(
      path.join(legacyDir, "quizzes.json"),
      JSON.stringify({ version: "legacy" }),
    );
    await fs.writeFile(
      path.join(targetDir, "quizzes.json"),
      JSON.stringify({ version: "current" }),
    );

    const result = await runScript("migrate-local-state.ts", {
      LEGACY_STATE_DIR: legacyDir,
      TARGET_STATE_DIR: targetDir,
    });
    expect(result.code).toBe(2);
    const report = JSON.parse(result.stdout);
    const quizEntry = report.stores.find(
      (s: { file: string }) => s.file === "quizzes.json",
    );
    expect(quizEntry.status).toBe("conflict");
    expect(
      await fs.readFile(path.join(targetDir, "quizzes.json"), "utf8"),
    ).toBe(JSON.stringify({ version: "current" }));
  });

  it("rejects invalid JSON in legacy store without copying", async () => {
    const legacyDir = path.join(bundleDir, "legacy-invalid");
    const targetDir = path.join(bundleDir, "target-invalid");
    await fs.mkdir(legacyDir, { recursive: true });
    await fs.writeFile(path.join(legacyDir, "word-clouds.json"), "{broken");

    const result = await runScript("migrate-local-state.ts", {
      LEGACY_STATE_DIR: legacyDir,
      TARGET_STATE_DIR: targetDir,
    });
    expect(result.code).toBe(1);
    const report = JSON.parse(result.stdout);
    const wcEntry = report.stores.find(
      (s: { file: string }) => s.file === "word-clouds.json",
    );
    expect(wcEntry.status).toBe("invalid_json");
    await expect(
      fs.access(path.join(targetDir, "word-clouds.json")),
    ).rejects.toThrow();
  });

  it("refuses to operate on the main stack without CONFIRM_MAIN_STACK=sim", async () => {
    const result = await runScript("migrate-local-state.ts", {
      SOURCE_CONTAINER: "meetstack-api",
      TARGET_STATE_VOLUME: "meetstack_api_data",
      CONFIRM_MAIN_STACK: undefined,
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain("Refusing main stack migration");
  });

  it("supports DRY_RUN=1 without writing target files", async () => {
    const legacyDir = path.join(bundleDir, "legacy-dry");
    const targetDir = path.join(bundleDir, "target-dry");
    await fs.mkdir(legacyDir, { recursive: true });
    await fs.writeFile(
      path.join(legacyDir, "settings-state.json"),
      JSON.stringify({ preferencesByUser: {} }),
    );

    const result = await runScript("migrate-local-state.ts", {
      LEGACY_STATE_DIR: legacyDir,
      TARGET_STATE_DIR: targetDir,
      DRY_RUN: "1",
    });
    expect(result.code).toBe(0);
    const report = JSON.parse(result.stdout);
    const entry = report.stores.find(
      (s: { file: string }) => s.file === "settings-state.json",
    );
    expect(entry.status).toBe("would_migrate");
    await expect(
      fs.access(path.join(targetDir, "settings-state.json")),
    ).rejects.toThrow();
  });

  it("fails explicitly in Docker mode when SOURCE_CONTAINER does not exist", async () => {
    const result = await runScript("migrate-local-state.ts", {
      SOURCE_CONTAINER: "meetstack-nonexistent-container-r4",
      TARGET_STATE_VOLUME: "meetstack-nonexistent-volume-r4",
    });
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(
      "Source container not found or inaccessible",
    );
  });

  it("does not suppress operational errors with 2>/dev/null || true", async () => {
    const source = await fs.readFile(
      path.join(rootDir, "scripts/migrate-local-state.ts"),
      "utf8",
    );
    expect(source).not.toContain("2>/dev/null || true");
  });
});
