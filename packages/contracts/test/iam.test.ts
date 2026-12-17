import { describe, expect, it } from "vitest";
import {
  AdminCreateUserInputSchema,
  LoginInputSchema,
  PasswordPolicySchema,
  UsernameSchema,
} from "../src/index.js";

describe("UsernameSchema", () => {
  it("trims and lowercases before validating", () => {
    expect(UsernameSchema.parse("  Admin.User ")).toBe("admin.user");
  });

  it.each(["abc", "a_b-c.d", "user123", "x".repeat(32)])("accepts %j", (u) => {
    expect(UsernameSchema.safeParse(u).success).toBe(true);
  });

  it.each([
    "ab",
    "x".repeat(33),
    ".leading",
    "_leading",
    "joão",
    "with space",
    "user@domain",
  ])("rejects %j", (u) => {
    expect(UsernameSchema.safeParse(u).success).toBe(false);
  });
});

describe("PasswordPolicySchema", () => {
  it.each([
    [11, false],
    [12, true],
    [128, true],
    [129, false],
  ])("length %i is valid: %j", (length, expected) => {
    expect(PasswordPolicySchema.safeParse("x".repeat(length)).success).toBe(
      expected,
    );
  });
});

describe("LoginInputSchema", () => {
  it("accepts either identifier or email alone", () => {
    expect(
      LoginInputSchema.safeParse({ identifier: "admin", password: "p" })
        .success,
    ).toBe(true);
    expect(
      LoginInputSchema.safeParse({ email: "a@b.co", password: "p" }).success,
    ).toBe(true);
  });

  it("requires at least one identification field", () => {
    const result = LoginInputSchema.safeParse({ password: "p" });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.path).toEqual(["identifier"]);
  });

  it("accepts identifier and email when they match ignoring case and spaces", () => {
    expect(
      LoginInputSchema.safeParse({
        identifier: " Admin@Example.com ",
        email: "admin@example.com",
        password: "p",
      }).success,
    ).toBe(true);
  });

  it("rejects conflicting identifier and email", () => {
    const result = LoginInputSchema.safeParse({
      identifier: "alice",
      email: "bob@example.com",
      password: "p",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toBe(
      "Campos de identificação conflitantes.",
    );
  });

  it("requires a non-empty password", () => {
    expect(
      LoginInputSchema.safeParse({ identifier: "admin", password: "" }).success,
    ).toBe(false);
  });
});

describe("AdminCreateUserInputSchema", () => {
  it("defaults new users to viewer with a forced password change", () => {
    const parsed = AdminCreateUserInputSchema.parse({
      name: "Maria",
      email: "maria@example.com",
      password: "a-strong-password",
    });
    expect(parsed.role).toBe("viewer");
    expect(parsed.mustChangePassword).toBe(true);
  });

  it("rejects unknown roles and invalid emails", () => {
    const base = {
      name: "Maria",
      email: "maria@example.com",
      password: "a-strong-password",
    };
    expect(
      AdminCreateUserInputSchema.safeParse({ ...base, role: "root" }).success,
    ).toBe(false);
    expect(
      AdminCreateUserInputSchema.safeParse({ ...base, email: "maria" }).success,
    ).toBe(false);
  });
});
