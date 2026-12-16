#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import cp from "node:child_process";
import { createRequire } from "node:module";
const req = createRequire(
  path.resolve(process.cwd(), "packages/core/src/index.js"),
);
const { S3Client, PutObjectCommand, HeadObjectCommand } =
  req("@aws-sdk/client-s3");
const e = process.env;
const bundle = path.resolve(e.BACKUP_BUNDLE ?? "");
const container =
  e.POSTGRES_CONTAINER ?? `${e.COMPOSE_PROJECT ?? "meetstack-r4-src"}-postgres`;
const db = e.POSTGRES_DB ?? "meetstack";
const user = e.POSTGRES_USER ?? "meetstack";
const stateUid = e.API_STATE_UID ?? "1001";
const stateGid = e.API_STATE_GID ?? "1001";
async function main() {
  if (!/^\d+$/.test(stateUid) || !/^\d+$/.test(stateGid))
    throw new Error(
      "Invalid API_STATE_UID/API_STATE_GID; numeric IDs required",
    );
  if (!bundle || !fs.existsSync(path.join(bundle, "manifest.json")))
    throw new Error("BACKUP_BUNDLE with manifest.json is required");
  if (
    (container === "meetstack-postgres" || e.COMPOSE_PROJECT === "meetstack") &&
    e.CONFIRM_LIVE_RESTORE !== "sim"
  )
    throw new Error("Refusing live restore; set CONFIRM_LIVE_RESTORE=sim");
  if (e.ALLOW_TARGET_OVERWRITE !== "1")
    throw new Error("Refusing target overwrite; set ALLOW_TARGET_OVERWRITE=1");
  cp.execFileSync("pnpm", ["exec", "tsx", "scripts/backup-verify.ts"], {
    stdio: "inherit",
    env: { ...e, BACKUP_BUNDLE: bundle, VERIFY_LIVE_OBJECTS: "0" },
  });
  const dump = path.join(bundle, "database/meetstack.dump");
  cp.execFileSync(
    "docker",
    [
      "exec",
      "-i",
      container,
      "pg_restore",
      "-U",
      user,
      "-d",
      db,
      "--clean",
      "--if-exists",
      "--no-owner",
      "--no-privileges",
    ],
    { input: fs.readFileSync(dump), stdio: ["pipe", "inherit", "inherit"] },
  );
  const s3 = new S3Client({
    endpoint: e.S3_ENDPOINT ?? "http://127.0.0.1:59010",
    region: e.S3_REGION ?? "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: e.S3_ACCESS_KEY_ID ?? "r4_src_access",
      secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? "r4_src_secret",
    },
  });
  const index = JSON.parse(
    fs.readFileSync(path.join(bundle, "objects/index.json"), "utf8"),
  );
  for (const o of index.objects ?? []) {
    await s3.send(
      new PutObjectCommand({
        Bucket: e.S3_BUCKET ?? "r4-src-bucket",
        Key: o.key,
        Body: fs.createReadStream(path.join(bundle, "objects", o.key)),
        ContentType: o.contentType,
      }),
    );
    await s3.send(
      new HeadObjectCommand({
        Bucket: e.S3_BUCKET ?? "r4-src-bucket",
        Key: o.key,
      }),
    );
  }
  const localStateDir = path.join(bundle, "local-state");
  if (
    fs.existsSync(localStateDir) &&
    fs.readdirSync(localStateDir).length > 0
  ) {
    const stateVol =
      e.API_STATE_VOLUME ??
      `${e.COMPOSE_PROJECT ?? "meetstack-r4-src"}-api-data`;
    cp.execFileSync(
      "docker",
      [
        "run",
        "--rm",
        "-v",
        `${stateVol}:/target`,
        "-v",
        `${localStateDir}:/src:ro`,
        "alpine:3.20",
        "sh",
        "-c",
        `cp -a /src/. /target/ && chown -R ${stateUid}:${stateGid} /target && find /target -type d -exec chmod 700 {} + && find /target -type f -exec chmod 600 {} +`,
      ],
      { stdio: "inherit" },
    );
  }
  console.log(
    `restored ${JSON.parse(fs.readFileSync(path.join(bundle, "manifest.json"), "utf8")).backupId}`,
  );
}
main().catch((x) => {
  console.error(`Restore failed: ${x instanceof Error ? x.message : x}`);
  process.exit(1);
});
