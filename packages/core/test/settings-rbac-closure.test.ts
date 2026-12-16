import { describe, expect, it } from "vitest";
import { SettingsRegistry } from "../src/settings/settings-registry.js";
import { InMemoryRbacRepository } from "../src/iam/rbac-repository.js";

describe("Settings and RBAC closure", () => {
  it("filters settings registry by effective permissions", () => {
    const registry = new SettingsRegistry();
    const profile = registry.listForCaller({ permissions: [] });
    expect(profile.some((item) => item.category === "profile")).toBe(true);
    expect(profile.some((item) => item.category === "account-security")).toBe(
      true,
    );
    expect(
      registry
        .listForCaller({ permissions: ["users.read"] })
        .some((item) => item.category === "users"),
    ).toBe(true);
    expect(
      registry
        .listForCaller({ permissions: ["roles.read"] })
        .some((item) => item.category === "roles"),
    ).toBe(true);
  });

  it("does not grant permissions from a disabled in-memory role", async () => {
    const users = new Map<
      string,
      { id: string; role: "viewer"; status: "active"; createdAt: Date }
    >();
    const userId = "00000000-0000-0000-0000-000000000001";
    users.set(userId, {
      id: userId,
      role: "viewer",
      status: "active",
      createdAt: new Date(),
    });
    const repo = new InMemoryRbacRepository({
      findUserById: async (id) => users.get(id) as never,
      listUsers: async () => Array.from(users.values()) as never,
    });
    const role = await repo.createCustomRole({
      slug: "disabled-role",
      displayName: "Disabled role",
      description: null,
      scopeType: "global",
      permissions: ["users.read"],
      grantedBy: null,
    });
    await repo.assignUserRole(userId, role.id, "global", null);
    await repo.updateCustomRole(role.id, { status: "disabled" });
    const effective = await repo.getUserEffectivePermissions(userId);
    expect(effective.permissions).not.toContain("users.read");
  });
});
