#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import cp from "node:child_process";
import { createRequire } from "node:module";
const req = createRequire(
  path.resolve(process.cwd(), "packages/core/src/index.js"),
);
const { S3Client, HeadObjectCommand, GetObjectCommand } =
  req("@aws-sdk/client-s3");
const e = process.env;
const root = path.resolve(
  e.BACKUP_BUNDLE ?? e.BACKUP_DIR ?? path.join(process.cwd(), "backups"),
);
const container =
  e.POSTGRES_CONTAINER ?? `${e.COMPOSE_PROJECT ?? "meetstack-r4-src"}-postgres`;
const hash = (f: string) =>
  new Promise<string>((resolve, reject) => {
    const h = crypto.createHash("sha256");
    const s = fs.createReadStream(f);
    s.on("data", (x) => h.update(x));
    s.on("error", reject);
    s.on("end", () => resolve(h.digest("hex")));
  });
async function main() {
  if (!fs.existsSync(path.join(root, "manifest.json")))
    throw new Error("manifest.json missing");
  const m = JSON.parse(
    fs.readFileSync(path.join(root, "manifest.json"), "utf8"),
  );
  if (typeof m.formatVersion !== "string" || !m.formatVersion.startsWith("2."))
    throw new Error("incompatible formatVersion");
  const lines = fs
    .readFileSync(path.join(root, "checksums.sha256"), "utf8")
    .trim()
    .split("\n");
  for (const line of lines) {
    const [expected, rel] = line.split(/\s{2,}/);
    const f = path.join(root, rel);
    if (!fs.existsSync(f)) throw new Error(`missing bundle file: ${rel}`);
    if ((await hash(f)) !== expected)
      throw new Error(`checksum mismatch: ${rel}`);
  }
  const dump = path.join(root, "database/meetstack.dump");
  cp.execFileSync("docker", ["exec", "-i", container, "pg_restore", "--list"], {
    input: fs.readFileSync(dump),
    stdio: ["pipe", "pipe", "pipe"],
  });
  const index = JSON.parse(
    fs.readFileSync(path.join(root, "objects/index.json"), "utf8"),
  );
  if (e.VERIFY_LIVE_OBJECTS !== "0") {
    const s3 = new S3Client({
      endpoint: e.S3_ENDPOINT ?? "http://127.0.0.1:59010",
      region: e.S3_REGION ?? "us-east-1",
      forcePathStyle: true,
      credentials: {
        accessKeyId: e.S3_ACCESS_KEY_ID ?? "r4_src_access",
        secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? "r4_src_secret",
      },
    });
    for (const o of index.objects ?? []) {
      await s3.send(
        new HeadObjectCommand({
          Bucket: e.S3_BUCKET ?? "r4-src-bucket",
          Key: o.key,
        }),
      );
      const g = await s3.send(
        new GetObjectCommand({
          Bucket: e.S3_BUCKET ?? "r4-src-bucket",
          Key: o.key,
        }),
      );
      const chunks: Buffer[] = [];
      for await (const c of g.Body as any) chunks.push(Buffer.from(c));
      if (
        crypto
          .createHash("sha256")
          .update(Buffer.concat(chunks))
          .digest("hex") !== o.sha256
      )
        throw new Error(`object checksum mismatch: ${o.key}`);
    }
  }
  console.log(`verified ${m.backupId}`);
}
main().catch((x) => {
  console.error(
    `Backup verification failed: ${x instanceof Error ? x.message : x}`,
  );
  process.exit(1);
});
