#!/usr/bin/env tsx
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import cp from "node:child_process";
import { createRequire } from "node:module";
import { pipeline } from "node:stream/promises";

const req = createRequire(
  path.resolve(process.cwd(), "packages/core/src/index.js"),
);
const { S3Client, ListObjectsV2Command, GetObjectCommand, HeadObjectCommand } =
  req("@aws-sdk/client-s3");
const e = process.env;
const project = e.COMPOSE_PROJECT ?? "meetstack-r4-src";
const container = e.POSTGRES_CONTAINER ?? `${project}-postgres`;
const root = path.resolve(e.BACKUP_DIR ?? path.join(process.cwd(), "backups"));
const endpoint = e.S3_ENDPOINT ?? "http://127.0.0.1:59010";
const bucket = e.S3_BUCKET ?? "r4-src-bucket";
const user = e.POSTGRES_USER ?? "meetstack";
const db = e.POSTGRES_DB ?? "meetstack";
const hash = (f: string) =>
  new Promise<string>((resolve, reject) => {
    const h = crypto.createHash("sha256");
    const s = fs.createReadStream(f);
    s.on("data", (x) => h.update(x));
    s.on("error", reject);
    s.on("end", () => resolve(h.digest("hex")));
  });
function guard() {
  if (
    (container === "meetstack-postgres" ||
      project === "meetstack" ||
      endpoint.includes(":3000") ||
      endpoint.includes(":3002")) &&
    e.CONFIRM_MAIN_STACK !== "sim"
  )
    throw new Error("Refusing main stack; set CONFIRM_MAIN_STACK=sim");
  const row = cp
    .execFileSync("df", ["-Pk", root], { encoding: "utf8" })
    .trim()
    .split("\n")
    .at(-1)!
    .trim()
    .split(/\s+/);
  if (Number(row[3]) < Number(e.MIN_FREE_KB ?? 1048576))
    throw new Error("Insufficient free disk space");
}
function run(args: string[], out: string) {
  const fd = fs.openSync(out, "w");
  try {
    cp.execFileSync("docker", args, { stdio: ["ignore", fd, "pipe"] });
  } finally {
    fs.closeSync(fd);
  }
}
async function main() {
  guard();
  fs.mkdirSync(root, { recursive: true });
  const id = e.BACKUP_ID ?? `backup_${Date.now()}`;
  const dir = path.join(root, id);
  for (const x of ["database", "objects", "configuration", "metadata"])
    fs.mkdirSync(path.join(dir, x), { recursive: true });
  const dump = path.join(dir, "database/meetstack.dump");
  run(["exec", "-i", container, "pg_dump", "-U", user, "-Fc", db], dump);
  if (!fs.statSync(dump).size)
    throw new Error("pg_dump produced an empty file");
  const s3 = new S3Client({
    endpoint,
    region: e.S3_REGION ?? "us-east-1",
    forcePathStyle: true,
    credentials: {
      accessKeyId: e.S3_ACCESS_KEY_ID ?? "r4_src_access",
      secretAccessKey: e.S3_SECRET_ACCESS_KEY ?? "r4_src_secret",
    },
  });
  const listed = await s3.send(new ListObjectsV2Command({ Bucket: bucket }));
  const objects: any[] = [];
  for (const item of listed.Contents ?? []) {
    if (!item.Key) continue;
    const f = path.join(dir, "objects", item.Key);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    const got = await s3.send(
      new GetObjectCommand({ Bucket: bucket, Key: item.Key }),
    );
    await pipeline(got.Body as NodeJS.ReadableStream, fs.createWriteStream(f));
    const head = await s3.send(
      new HeadObjectCommand({ Bucket: bucket, Key: item.Key }),
    );
    objects.push({
      key: item.Key,
      size: fs.statSync(f).size,
      contentType: head.ContentType ?? "application/octet-stream",
      sha256: await hash(f),
    });
  }
  fs.writeFileSync(
    path.join(dir, "objects/index.json"),
    JSON.stringify({ objects }, null, 2),
  );
  const migrations = cp
    .execFileSync(
      "docker",
      [
        "exec",
        container,
        "psql",
        "-U",
        user,
        "-d",
        db,
        "-Atc",
        "select id from drizzle.__drizzle_migrations order by id",
      ],
      { encoding: "utf8" },
    )
    .trim()
    .split("\n")
    .filter(Boolean);
  const counts = cp.execFileSync(
    "docker",
    [
      "exec",
      container,
      "psql",
      "-U",
      user,
      "-d",
      db,
      "-Atc",
      "select table_name from information_schema.tables where table_schema='public' order by table_name",
    ],
    { encoding: "utf8" },
  );
  fs.writeFileSync(
    path.join(dir, "metadata/db-summary.json"),
    JSON.stringify({ tables: counts.trim().split("\n"), migrations }, null, 2),
  );
  fs.writeFileSync(
    path.join(dir, "configuration/effective-config.json"),
    JSON.stringify(
      {
        composeProject: project,
        postgresContainer: container,
        postgresDatabase: db,
        s3Endpoint: endpoint,
        s3Bucket: bucket,
      },
      null,
      2,
    ),
  );
  const files = [
    "database/meetstack.dump",
    "objects/index.json",
    ...objects.map((o) => `objects/${o.key}`),
    "configuration/effective-config.json",
    "metadata/db-summary.json",
  ];
  const includedComponents = [
    "database",
    "objects",
    "configuration",
    "metadata",
  ];
  const absentComponents: string[] = [];
  const apiContainer = e.API_CONTAINER ?? `${project}-api`;
  const existingContainers = cp
    .execFileSync("docker", ["ps", "-a", "--format", "{{.Names}}"], {
      encoding: "utf8",
    })
    .split("\n");
  if (existingContainers.includes(apiContainer)) {
    const localStateDir = path.join(dir, "local-state");
    fs.mkdirSync(localStateDir, { recursive: true });
    try {
      cp.execFileSync(
        "docker",
        ["cp", `${apiContainer}:/app/feature-state/.`, localStateDir],
        { stdio: "pipe" },
      );
      const localFiles = fs
        .readdirSync(localStateDir)
        .filter((f) => fs.statSync(path.join(localStateDir, f)).isFile())
        .sort();
      if (localFiles.length > 0) {
        for (const f of localFiles) files.push(`local-state/${f}`);
        includedComponents.push("local-state");
      } else {
        absentComponents.push("local-state");
      }
    } catch {
      absentComponents.push("local-state");
    }
  } else {
    absentComponents.push("local-state");
  }
  const lines: string[] = [];
  for (const f of files) lines.push(`${await hash(path.join(dir, f))}  ${f}`);
  fs.writeFileSync(path.join(dir, "checksums.sha256"), lines.join("\n") + "\n");
  const manifest = {
    formatVersion: "2.0.0",
    backupId: id,
    meetstackVersion: JSON.parse(
      fs.readFileSync(path.resolve(process.cwd(), "package.json"), "utf8"),
    ).version,
    schemaVersion: migrations.at(-1) ?? null,
    appliedMigrations: migrations.map(Number),
    timestamp: new Date().toISOString(),
    includedComponents,
    absentComponents,
    sourceIdentity: {
      composeProject: project,
      postgresContainer: container,
      s3Bucket: bucket,
    },
    sizeBytes: files.reduce(
      (n, f) => n + fs.statSync(path.join(dir, f)).size,
      0,
    ),
    checksums: Object.fromEntries(lines.map((x) => x.split("  "))),
    backupResult: "success",
    consistencyStrategy: "pg_dump transaction + S3 listing",
  };
  fs.writeFileSync(
    path.join(dir, "manifest.json"),
    JSON.stringify(manifest, null, 2),
  );
  console.log(dir);
}
main().catch((x) => {
  console.error(`Backup failed: ${x instanceof Error ? x.message : x}`);
  process.exit(1);
});
