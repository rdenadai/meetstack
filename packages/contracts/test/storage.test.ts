import { describe, expect, it } from "vitest";
import {
  StorageAssetUrlSchema,
  StoragePageSchema,
  StorageUploadSchema,
} from "../src/index.js";

const FILE_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";

describe("StorageAssetUrlSchema", () => {
  it.each([
    `/api/storage/files/${FILE_ID}`,
    "http://localhost:3000/image.png",
    "https://cdn.example.com/a/b.webp?v=2",
  ])("accepts %j", (url) => {
    expect(StorageAssetUrlSchema.safeParse(url).success).toBe(true);
  });

  it.each([
    `/api/storage/files/${FILE_ID.toUpperCase()}`,
    `/api/storage/files/${FILE_ID}/../secret`,
    "/api/storage/files/../../etc/passwd",
    "ftp://example.com/file.png",
    "data:image/png;base64,AAAA",
    "https://user@example.com/file.png",
    "not a url",
    `https://example.com/${"a".repeat(2048)}`,
  ])("rejects %j", (url) => {
    expect(StorageAssetUrlSchema.safeParse(url).success).toBe(false);
  });
});

describe("StorageUploadSchema", () => {
  const scope = { tool: "live-raffle", sessionCode: "ABC234" };

  it("trims the filename", () => {
    expect(
      StorageUploadSchema.parse({ ...scope, filename: "  prize.png  " })
        .filename,
    ).toBe("prize.png");
  });

  it.each([
    ["forward slash", "../prize.png"],
    ["backslash", "..\\prize.png"],
    ["control character", "prize\u0007.png"],
    ["format character", "prize\u202e.png"],
    ["blank", "   "],
    ["over 200 characters", `${"x".repeat(197)}.png`],
  ])("rejects a filename with %s", (_label, filename) => {
    expect(StorageUploadSchema.safeParse({ ...scope, filename }).success).toBe(
      false,
    );
  });

  it("restricts the tool scope and session code format", () => {
    expect(
      StorageUploadSchema.safeParse({
        ...scope,
        tool: "mascot-racer",
        filename: "a.png",
      }).success,
    ).toBe(false);
    expect(
      StorageUploadSchema.safeParse({
        ...scope,
        sessionCode: "abc234",
        filename: "a.png",
      }).success,
    ).toBe(false);
  });

  it("rejects unknown keys", () => {
    expect(
      StorageUploadSchema.safeParse({
        ...scope,
        filename: "a.png",
        contentType: "image/png",
      }).success,
    ).toBe(false);
  });
});

describe("StoragePageSchema", () => {
  it("accepts an empty cursor or a UUID cursor only", () => {
    expect(StoragePageSchema.safeParse({}).success).toBe(true);
    expect(StoragePageSchema.safeParse({ after: FILE_ID }).success).toBe(true);
    expect(StoragePageSchema.safeParse({ after: "page-2" }).success).toBe(
      false,
    );
    expect(StoragePageSchema.safeParse({ limit: 10 }).success).toBe(false);
  });
});
