import { describe, expect, it } from "vitest";
import { ToolManifestSchema } from "../src/index.js";

const validManifest = {
  id: "live-raffle",
  name: "Live Raffle",
  description: "Draw winners live with audience registration",
  version: "1.0.0",
  category: "engagement",
  icon: "Ticket",
  routes: [{ path: "/tools/live-raffle", label: "Home" }],
  runtime: { backend: true, realtime: true },
};

function parseWith(overrides: Record<string, unknown>) {
  return ToolManifestSchema.safeParse({ ...validManifest, ...overrides });
}

describe("ToolManifestSchema", () => {
  it("applies defaults for optional collections, status and runtime flags", () => {
    const parsed = ToolManifestSchema.parse(validManifest);
    expect(parsed.status).toBe("available");
    expect(parsed.capabilities).toEqual([]);
    expect(parsed.permissions).toEqual([]);
    expect(parsed.runtime).toEqual({
      backend: true,
      realtime: true,
      database: false,
      cache: false,
    });
  });

  it.each(["ab", "tool2", "mascot-racer", "a1-b2-c3", "x".repeat(50)])(
    "accepts kebab-case id %j",
    (id) => {
      expect(parseWith({ id }).success).toBe(true);
    },
  );

  it.each([
    "a",
    "x".repeat(51),
    "-leading",
    "trailing-",
    "double--hyphen",
    "Upper",
    "snake_case",
    "with space",
  ])("rejects id %j", (id) => {
    expect(parseWith({ id }).success).toBe(false);
  });

  it.each([
    "0.0.1",
    "10.20.30",
    "1.0.0-beta.1",
    "1.0.0+build.5",
    "2.1.0-rc.1+sha.abc",
  ])("accepts semantic version %j", (version) => {
    expect(parseWith({ version }).success).toBe(true);
  });

  it.each(["1.0", "v1.0.0", "01.0.0", "1.0.0.0", "1.0.0-", ""])(
    "rejects non-semver version %j",
    (version) => {
      expect(parseWith({ version }).success).toBe(false);
    },
  );

  it("requires at least one route with non-empty path and label", () => {
    expect(parseWith({ routes: [] }).success).toBe(false);
    expect(parseWith({ routes: [{ path: "", label: "Home" }] }).success).toBe(
      false,
    );
    expect(parseWith({ routes: [{ path: "/x", label: "" }] }).success).toBe(
      false,
    );
  });

  it("validates route roles against the tool role enum", () => {
    expect(
      parseWith({
        routes: [{ path: "/screen", label: "Screen", role: "screen" }],
      }).success,
    ).toBe(true);
    expect(
      parseWith({ routes: [{ path: "/admin", label: "Admin", role: "admin" }] })
        .success,
    ).toBe(false);
  });

  it("enforces description length bounds", () => {
    expect(parseWith({ description: "too short" }).success).toBe(false);
    expect(parseWith({ description: "x".repeat(10) }).success).toBe(true);
    expect(parseWith({ description: "x".repeat(501) }).success).toBe(false);
  });

  it("rejects unknown categories and statuses", () => {
    expect(parseWith({ category: "games" }).success).toBe(false);
    expect(parseWith({ status: "retired" }).success).toBe(false);
    expect(parseWith({ status: "deprecated" }).success).toBe(true);
  });

  it("rejects empty capability and permission entries", () => {
    expect(parseWith({ capabilities: [""] }).success).toBe(false);
    expect(parseWith({ permissions: [""] }).success).toBe(false);
  });

  it("requires the runtime block", () => {
    const { runtime: _runtime, ...withoutRuntime } = validManifest;
    expect(ToolManifestSchema.safeParse(withoutRuntime).success).toBe(false);
  });
});
