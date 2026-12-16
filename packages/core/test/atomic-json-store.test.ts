import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { writeJsonFileAtomic } from "../src/persistence/atomic-json-store.js";

describe("writeJsonFileAtomic", () => {
  let tempDir: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "meetstack-atomic-json-"));
  });

  afterEach(() => {
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it("writes valid JSON with restrictive 0700/0600 permissions and no temp leftovers", () => {
    const target = path.join(tempDir, "nested", "state.json");
    writeJsonFileAtomic(target, { ok: true, count: 1 });

    const dirStat = fs.statSync(path.dirname(target));
    const fileStat = fs.statSync(target);
    expect(dirStat.mode & 0o777).toBe(0o700);
    expect(fileStat.mode & 0o777).toBe(0o600);
    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({
      ok: true,
      count: 1,
    });
    expect(fs.readdirSync(path.dirname(target))).toEqual(["state.json"]);
  });

  it("updates an existing file cleanly", () => {
    const target = path.join(tempDir, "state.json");
    writeJsonFileAtomic(target, { version: 1 });
    writeJsonFileAtomic(target, { version: 2, updated: true });

    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({
      version: 2,
      updated: true,
    });
    expect(fs.readdirSync(tempDir)).toEqual(["state.json"]);
  });

  it("preserves last valid JSON and cleans temp file on controlled write failure", () => {
    const target = path.join(tempDir, "state.json");
    writeJsonFileAtomic(target, { version: 1, stable: true });

    expect(() =>
      writeJsonFileAtomic(
        target,
        { version: 2, broken: true },
        {
          fsOps: {
            writeFileSync: () => {
              throw new Error("simulated write failure");
            },
          },
        },
      ),
    ).toThrow("simulated write failure");

    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({
      version: 1,
      stable: true,
    });
    expect(fs.readdirSync(tempDir)).toEqual(["state.json"]);
  });

  it("preserves last valid JSON and cleans temp file on failure before replacement", () => {
    const target = path.join(tempDir, "state.json");
    writeJsonFileAtomic(target, { version: 1, stable: true });

    expect(() =>
      writeJsonFileAtomic(
        target,
        { version: 2, broken: true },
        {
          fsOps: {
            renameSync: () => {
              throw new Error("simulated rename failure");
            },
          },
        },
      ),
    ).toThrow("simulated rename failure");

    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({
      version: 1,
      stable: true,
    });
    expect(fs.readdirSync(tempDir)).toEqual(["state.json"]);
  });

  it("keeps the renamed state when directory fsync fails after replacement", () => {
    const target = path.join(tempDir, "post-rename.json");
    writeJsonFileAtomic(target, { version: 1 });
    let fsyncCalls = 0;

    expect(() =>
      writeJsonFileAtomic(
        target,
        { version: 2 },
        {
          fsOps: {
            fsyncSync: () => {
              fsyncCalls += 1;
              if (fsyncCalls === 2) {
                const error = new Error(
                  "simulated EIO",
                ) as NodeJS.ErrnoException;
                error.code = "EIO";
                throw error;
              }
            },
          },
        },
      ),
    ).not.toThrow();

    expect(JSON.parse(fs.readFileSync(target, "utf8"))).toEqual({ version: 2 });
    expect(fs.readdirSync(tempDir)).toEqual(["post-rename.json"]);
  });

  it("handles rapid sequential/concurrent writes without corrupting JSON or leaving temp files", async () => {
    const target = path.join(tempDir, "concurrent.json");
    await Promise.all(
      Array.from({ length: 12 }, (_, idx) =>
        Promise.resolve().then(() => {
          writeJsonFileAtomic(target, { seq: idx });
        }),
      ),
    );

    const parsed = JSON.parse(fs.readFileSync(target, "utf8")) as {
      seq: number;
    };
    expect(typeof parsed.seq).toBe("number");
    expect(fs.readdirSync(tempDir)).toEqual(["concurrent.json"]);
  });
});
