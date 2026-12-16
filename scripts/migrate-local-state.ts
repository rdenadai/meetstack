#!/usr/bin/env tsx
import crypto from "node:crypto";
import cp from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const STORE_FILES = [
  "features-state.json",
  "module-settings.json",
  "settings-state.json",
  "mascot-racer.json",
  "quizzes.json",
  "quiz-sessions.json",
  "word-clouds.json",
] as const;

type StoreStatus =
  | "absent_in_source"
  | "invalid_json"
  | "already_migrated"
  | "conflict"
  | "would_migrate"
  | "migrated";

interface StoreReport {
  file: string;
  status: StoreStatus;
  sourceSha256: string | null;
  targetSha256: string | null;
  bytes: number | null;
  error?: string;
}

function sha256Buffer(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex");
}

function formatExecError(err: unknown): string {
  if (err && typeof err === "object") {
    const stderr = (err as { stderr?: Buffer | string }).stderr;
    const stderrText =
      typeof stderr === "string"
        ? stderr.trim()
        : Buffer.isBuffer(stderr)
          ? stderr.toString("utf8").trim()
          : "";
    const msg = err instanceof Error ? err.message : String(err);
    return stderrText ? `${msg} (${stderrText})` : msg;
  }
  return String(err);
}

function isDockerPathNotFound(err: unknown): boolean {
  const details = formatExecError(err).toLowerCase();
  return (
    details.includes("could not find the file") ||
    details.includes("no such file or directory") ||
    details.includes("does not exist")
  );
}

function main(): void {
  const e = process.env;
  const uid = e.API_STATE_UID ?? "1001";
  const gid = e.API_STATE_GID ?? "1001";
  if (!/^\d+$/.test(uid) || !/^\d+$/.test(gid)) {
    throw new Error(
      "Invalid API_STATE_UID/API_STATE_GID; numeric IDs required",
    );
  }

  const sourceContainer = e.SOURCE_CONTAINER?.trim() || "";
  const targetVolume = e.TARGET_STATE_VOLUME?.trim() || "";
  const legacyDirEnv = e.LEGACY_STATE_DIR?.trim() || "";
  const targetDirEnv = e.TARGET_STATE_DIR?.trim() || "";
  const composeProject = e.COMPOSE_PROJECT?.trim() || "";
  const dryRun = e.DRY_RUN === "1";
  const reportPath = e.MIGRATION_REPORT_PATH?.trim() || "";

  if (
    (sourceContainer === "meetstack-api" ||
      targetVolume === "meetstack_api_data" ||
      composeProject === "meetstack") &&
    e.CONFIRM_MAIN_STACK !== "sim"
  ) {
    throw new Error(
      "Refusing main stack migration; set CONFIRM_MAIN_STACK=sim",
    );
  }

  const isDockerMode = Boolean(sourceContainer || targetVolume);
  if (isDockerMode && (!sourceContainer || !targetVolume)) {
    throw new Error(
      "Docker mode requires both SOURCE_CONTAINER and TARGET_STATE_VOLUME",
    );
  }
  if (!isDockerMode && (!legacyDirEnv || !targetDirEnv)) {
    throw new Error(
      "Directory mode requires both LEGACY_STATE_DIR and TARGET_STATE_DIR",
    );
  }

  let stagingRoot = "";
  let sourceDir = legacyDirEnv ? path.resolve(legacyDirEnv) : "";
  let targetDir = targetDirEnv ? path.resolve(targetDirEnv) : "";

  try {
    if (isDockerMode) {
      stagingRoot = fs.mkdtempSync(
        path.join(os.tmpdir(), "meetstack-migrate-state-"),
      );
      sourceDir = path.join(stagingRoot, "source");
      targetDir = path.join(stagingRoot, "target");
      fs.mkdirSync(sourceDir, { recursive: true, mode: 0o700 });
      fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });

      try {
        cp.execFileSync("docker", ["container", "inspect", sourceContainer], {
          stdio: "pipe",
        });
      } catch (err) {
        throw new Error(
          `Source container not found or inaccessible: ${sourceContainer} — ${formatExecError(err)}`,
        );
      }

      try {
        cp.execFileSync("docker", ["volume", "inspect", targetVolume], {
          stdio: "pipe",
        });
      } catch (err) {
        throw new Error(
          `Target volume not found or inaccessible: ${targetVolume} — ${formatExecError(err)}`,
        );
      }

      const containerLegacyPath = legacyDirEnv || "/tmp/meetstack-data";
      try {
        cp.execFileSync(
          "docker",
          ["cp", `${sourceContainer}:${containerLegacyPath}/.`, sourceDir],
          { stdio: "pipe" },
        );
      } catch (err) {
        if (!isDockerPathNotFound(err)) {
          throw new Error(
            `Failed to copy legacy state from ${sourceContainer}:${containerLegacyPath}: ${formatExecError(err)}`,
          );
        }
        // Optional legacy directory does not exist in container; handled per-store as absent_in_source.
      }

      // Snapshot existing target volume contents read-only for conflict/idempotency checks.
      try {
        cp.execFileSync(
          "docker",
          [
            "run",
            "--rm",
            "-v",
            `${targetVolume}:/target:ro`,
            "-v",
            `${targetDir}:/out`,
            "alpine:3.20",
            "sh",
            "-c",
            'set -eu; [ -d /target ] && [ -r /target ]; if [ -n "$(ls -A /target)" ]; then cp -a /target/. /out/ && chmod -R u+rwX,go+rX /out; fi',
          ],
          { stdio: "pipe" },
        );
      } catch (err) {
        throw new Error(
          `Failed to snapshot target volume ${targetVolume}: ${formatExecError(err)}`,
        );
      }
    }

    const stores: StoreReport[] = [];
    const toCopyToVolume: string[] = [];
    let hasError = false;
    let hasConflict = false;

    for (const file of STORE_FILES) {
      const srcPath = path.join(sourceDir, file);
      const dstPath = path.join(targetDir, file);

      if (!fs.existsSync(srcPath) || !fs.statSync(srcPath).isFile()) {
        stores.push({
          file,
          status: "absent_in_source",
          sourceSha256: null,
          targetSha256: null,
          bytes: null,
        });
        continue;
      }

      const srcBuf = fs.readFileSync(srcPath);
      try {
        JSON.parse(srcBuf.toString("utf8"));
      } catch (err) {
        hasError = true;
        stores.push({
          file,
          status: "invalid_json",
          sourceSha256: sha256Buffer(srcBuf),
          targetSha256: null,
          bytes: srcBuf.length,
          error: err instanceof Error ? err.message : String(err),
        });
        continue;
      }

      const srcHash = sha256Buffer(srcBuf);

      if (fs.existsSync(dstPath) && fs.statSync(dstPath).isFile()) {
        const dstBuf = fs.readFileSync(dstPath);
        const dstHash = sha256Buffer(dstBuf);
        if (dstHash === srcHash) {
          stores.push({
            file,
            status: "already_migrated",
            sourceSha256: srcHash,
            targetSha256: dstHash,
            bytes: srcBuf.length,
          });
        } else {
          hasConflict = true;
          stores.push({
            file,
            status: "conflict",
            sourceSha256: srcHash,
            targetSha256: dstHash,
            bytes: srcBuf.length,
            error:
              "Target file exists with different content; refusing overwrite",
          });
        }
        continue;
      }

      if (dryRun) {
        stores.push({
          file,
          status: "would_migrate",
          sourceSha256: srcHash,
          targetSha256: null,
          bytes: srcBuf.length,
        });
        continue;
      }

      if (isDockerMode) {
        toCopyToVolume.push(file);
        stores.push({
          file,
          status: "migrated",
          sourceSha256: srcHash,
          targetSha256: srcHash,
          bytes: srcBuf.length,
        });
      } else {
        fs.mkdirSync(targetDir, { recursive: true, mode: 0o700 });
        fs.chmodSync(targetDir, 0o700);
        const tmpPath = path.join(targetDir, `.${file}.${process.pid}.tmp`);
        try {
          fs.writeFileSync(tmpPath, srcBuf, { mode: 0o600 });
          fs.renameSync(tmpPath, dstPath);
        } catch (err) {
          try {
            fs.unlinkSync(tmpPath);
          } catch {
            // ignore cleanup failure
          }
          throw err;
        }
        const postHash = sha256Buffer(fs.readFileSync(dstPath));
        if (postHash !== srcHash) {
          throw new Error(`Post-migration SHA-256 mismatch for ${file}`);
        }
        stores.push({
          file,
          status: "migrated",
          sourceSha256: srcHash,
          targetSha256: postHash,
          bytes: srcBuf.length,
        });
      }
    }

    if (isDockerMode && !dryRun && toCopyToVolume.length > 0) {
      const stageIn = path.join(stagingRoot, "upload");
      fs.mkdirSync(stageIn, { recursive: true, mode: 0o700 });
      for (const file of toCopyToVolume) {
        fs.copyFileSync(path.join(sourceDir, file), path.join(stageIn, file));
      }
      cp.execFileSync(
        "docker",
        [
          "run",
          "--rm",
          "-v",
          `${targetVolume}:/target`,
          "-v",
          `${stageIn}:/src:ro`,
          "alpine:3.20",
          "sh",
          "-c",
          `cp -a /src/. /target/ && chown -R ${uid}:${gid} /target && find /target -type d -exec chmod 700 {} + && find /target -type f -exec chmod 600 {} +`,
        ],
        { stdio: "pipe" },
      );

      // Verify post-migration SHA-256 directly from the target volume.
      const verifyDir = path.join(stagingRoot, "verify");
      fs.mkdirSync(verifyDir, { recursive: true, mode: 0o700 });
      try {
        cp.execFileSync(
          "docker",
          [
            "run",
            "--rm",
            "-v",
            `${targetVolume}:/target:ro`,
            "-v",
            `${verifyDir}:/out`,
            "alpine:3.20",
            "sh",
            "-c",
            'set -eu; [ -d /target ] && [ -r /target ]; if [ -n "$(ls -A /target)" ]; then cp -a /target/. /out/ && chmod -R u+rwX,go+rX /out; fi',
          ],
          { stdio: "pipe" },
        );
      } catch (err) {
        throw new Error(
          `Failed to verify target volume ${targetVolume}: ${formatExecError(err)}`,
        );
      }
      for (const file of toCopyToVolume) {
        const entry = stores.find((s) => s.file === file)!;
        const verifiedPath = path.join(verifyDir, file);
        if (!fs.existsSync(verifiedPath)) {
          throw new Error(
            `Incomplete migration: file missing in volume: ${file}`,
          );
        }
        const verifiedBuf = fs.readFileSync(verifiedPath);
        try {
          JSON.parse(verifiedBuf.toString("utf8"));
        } catch (err) {
          throw new Error(
            `Incomplete migration: invalid JSON in volume for ${file}: ${err instanceof Error ? err.message : String(err)}`,
          );
        }
        const verifiedHash = sha256Buffer(verifiedBuf);
        if (verifiedHash !== entry.sourceSha256) {
          throw new Error(
            `Incomplete migration: post-migration volume SHA-256 mismatch for ${file}`,
          );
        }
        entry.targetSha256 = verifiedHash;
      }
    }

    const exitCode = hasError ? 1 : hasConflict ? 2 : 0;
    const report = {
      mode: isDockerMode ? "docker" : "directory",
      dryRun,
      uid: Number(uid),
      gid: Number(gid),
      stores,
      exitCode,
    };

    const jsonOut = JSON.stringify(report, null, 2);
    if (reportPath) {
      fs.mkdirSync(path.dirname(path.resolve(reportPath)), { recursive: true });
      fs.writeFileSync(path.resolve(reportPath), jsonOut + "\n", "utf8");
    }
    console.log(jsonOut);
    process.exit(exitCode);
  } finally {
    if (stagingRoot) {
      fs.rmSync(stagingRoot, { recursive: true, force: true });
    }
  }
}

try {
  main();
} catch (err) {
  console.error(
    `Migration failed: ${err instanceof Error ? err.message : String(err)}`,
  );
  process.exit(1);
}
