import { describe, it, expect } from "vitest";
import {
  hashPassword,
  verifyPassword,
  IdentityService,
  InMemoryIdentityRepository,
  type PasswordResetMailer,
} from "@meetstack/core/server";
import { buildServer } from "../src/server.js";
import { bootstrapAdminSession } from "./helpers/auth-test-helper.js";

function extractCookieValue(
  setCookieHeader: string | string[] | undefined,
): string {
  const raw = Array.isArray(setCookieHeader)
    ? setCookieHeader[0]
    : setCookieHeader;
  if (!raw) return "";
  return raw.split(";")[0] ?? "";
}

describe("Phase 1B.2 — Identity & Authentication Security Suite", () => {
  it("hashes and verifies passwords with Argon2id and rejects weak passwords", async () => {
    const hash = await hashPassword("StrongPassphrase!2026");
    expect(hash.startsWith("$argon2id$")).toBe(true);
    expect(await verifyPassword(hash, "StrongPassphrase!2026")).toBe(true);
    expect(await verifyPassword(hash, "WrongPassphrase!2026")).toBe(false);

    await expect(hashPassword("short")).rejects.toThrow();
    await expect(hashPassword("password1234")).rejects.toThrow();
  });

  it("enforces atomic bootstrap, blocks concurrent/repeat bootstrap, and requires token when remote", async () => {
    const repo = new InMemoryIdentityRepository();
    const svc = new IdentityService(repo);
    const app = buildServer({ identityService: svc });

    const statusBefore = await app.inject({
      method: "GET",
      url: "/api/auth/bootstrap/status",
    });
    expect(statusBefore.statusCode).toBe(200);
    expect(statusBefore.json()).toEqual({
      needsBootstrap: true,
      requiresToken: false,
    });

    // Remote/proxied bootstrap without MEETSTACK_BOOTSTRAP_TOKEN must be rejected
    const remoteAttempt = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      headers: { "x-forwarded-for": "203.0.113.55" },
      payload: {
        name: "Remote Attacker",
        email: "attacker@example.com",
        password: "StrongPassphrase!2026",
      },
    });
    expect(remoteAttempt.statusCode).toBe(403);

    // Concurrent bootstrap race: only one succeeds (201), others fail (409)
    const [r1, r2, r3] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Admin One",
          email: "admin1@example.com",
          password: "StrongPassphrase!2026",
        },
      }),
      app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Admin Two",
          email: "admin2@example.com",
          password: "StrongPassphrase!2026",
        },
      }),
      app.inject({
        method: "POST",
        url: "/api/auth/bootstrap",
        payload: {
          name: "Admin Three",
          email: "admin3@example.com",
          password: "StrongPassphrase!2026",
        },
      }),
    ]);

    const codes = [r1.statusCode, r2.statusCode, r3.statusCode].sort();
    expect(codes).toEqual([201, 409, 409]);

    const statusAfter = await app.inject({
      method: "GET",
      url: "/api/auth/bootstrap/status",
    });
    expect(statusAfter.json().needsBootstrap).toBe(false);

    await app.close();
  });

  it("handles login, HttpOnly cookies, CSRF protection, session fixation, expiration, logout, and revocation", async () => {
    let currentTime = new Date("2026-12-11T12:00:00Z");
    const repo = new InMemoryIdentityRepository();
    const svc = new IdentityService(repo, {
      now: () => currentTime,
      sessionIdleTtlMs: 60 * 60 * 1000, // 1 hour
    });
    const app = buildServer({
      identityService: svc,
      corsOrigin: "http://localhost:3000",
    });

    const boot = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: {
        name: "Root Admin",
        email: "Admin@Example.com",
        password: "InitialAdminPassword!2026",
      },
    });
    expect(boot.statusCode).toBe(201);
    const bootSetCookie = String(boot.headers["set-cookie"]);
    expect(bootSetCookie).toContain("HttpOnly");
    expect(bootSetCookie).toContain("SameSite=Lax");
    const bootCookie = extractCookieValue(boot.headers["set-cookie"]);

    // Invalid login returns 401
    const badLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        email: "admin@example.com",
        password: "WrongPassword!2026",
      },
    });
    expect(badLogin.statusCode).toBe(401);

    // Valid login issues a brand-new session cookie (anti session-fixation)
    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      headers: { cookie: bootCookie },
      payload: {
        email: "  admin@example.com ",
        password: "InitialAdminPassword!2026",
      },
    });
    expect(loginRes.statusCode).toBe(200);
    const loginCookie = extractCookieValue(loginRes.headers["set-cookie"]);
    const { csrfToken } = loginRes.json() as { csrfToken: string };
    expect(loginCookie).not.toBe(bootCookie);
    expect(csrfToken.length).toBeGreaterThan(20);

    // /api/auth/me works with valid cookie
    const meRes = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: loginCookie },
    });
    expect(meRes.statusCode).toBe(200);
    expect(meRes.json().user.email).toBe("Admin@Example.com");

    // CSRF missing on state-changing request -> 403
    const csrfMissing = await app.inject({
      method: "PATCH",
      url: "/api/auth/profile",
      headers: { cookie: loginCookie },
      payload: { name: "Updated Name" },
    });
    expect(csrfMissing.statusCode).toBe(403);
    expect(csrfMissing.json().code).toBe("CSRF_TOKEN_INVALID");

    // CSRF with unauthorized Origin -> 403
    const csrfBadOrigin = await app.inject({
      method: "PATCH",
      url: "/api/auth/profile",
      headers: {
        cookie: loginCookie,
        "x-csrf-token": csrfToken,
        origin: "https://evil.example.com",
      },
      payload: { name: "Updated Name" },
    });
    expect(csrfBadOrigin.statusCode).toBe(403);

    // CSRF valid -> 200
    const profileOk = await app.inject({
      method: "PATCH",
      url: "/api/auth/profile",
      headers: {
        cookie: loginCookie,
        "x-csrf-token": csrfToken,
        origin: "http://localhost:3000",
      },
      payload: { name: "Admin Updated" },
    });
    expect(profileOk.statusCode).toBe(200);
    expect(profileOk.json().user.name).toBe("Admin Updated");

    // List active sessions (2 sessions: boot + login)
    const sessionsRes = await app.inject({
      method: "GET",
      url: "/api/auth/sessions",
      headers: { cookie: loginCookie },
    });
    expect(sessionsRes.statusCode).toBe(200);
    expect(sessionsRes.json().sessions).toHaveLength(2);

    // Change password revokes all previous sessions and rotates current session
    const changePw = await app.inject({
      method: "POST",
      url: "/api/auth/change-password",
      headers: { cookie: loginCookie, "x-csrf-token": csrfToken },
      payload: {
        currentPassword: "InitialAdminPassword!2026",
        newPassword: "RotatedAdminPassword!2026",
      },
    });
    expect(changePw.statusCode).toBe(200);
    const rotatedCookie = extractCookieValue(changePw.headers["set-cookie"]);
    const rotatedCsrf = changePw.json().csrfToken as string;

    // Old sessions are immediately rejected
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/auth/me",
          headers: { cookie: loginCookie },
        })
      ).statusCode,
    ).toBe(401);
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/auth/me",
          headers: { cookie: bootCookie },
        })
      ).statusCode,
    ).toBe(401);

    // Logout revokes rotated session
    const logoutRes = await app.inject({
      method: "POST",
      url: "/api/auth/logout",
      headers: { cookie: rotatedCookie, "x-csrf-token": rotatedCsrf },
    });
    expect(logoutRes.statusCode).toBe(200);
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/auth/me",
          headers: { cookie: rotatedCookie },
        })
      ).statusCode,
    ).toBe(401);

    // Re-login and test session expiration
    const login2 = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        email: "admin@example.com",
        password: "RotatedAdminPassword!2026",
      },
    });
    expect(login2.statusCode).toBe(200);
    const cookie2 = extractCookieValue(login2.headers["set-cookie"]);

    currentTime = new Date("2026-12-11T14:00:00Z"); // +2h > 1h TTL
    const expiredMe = await app.inject({
      method: "GET",
      url: "/api/auth/me",
      headers: { cookie: cookie2 },
    });
    expect(expiredMe.statusCode).toBe(401);

    await app.close();
  });

  it("enforces admin-only user management, last-admin protection, disabled account lockout, and rejects forged headers", async () => {
    const repo = new InMemoryIdentityRepository();
    const svc = new IdentityService(repo);
    const app = buildServer({ identityService: svc });

    const boot = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: {
        name: "Primary Admin",
        email: "root@example.com",
        password: "PrimaryAdminPassword!2026",
      },
    });
    const adminCookie = extractCookieValue(boot.headers["set-cookie"]);
    const adminCsrf = boot.json().csrfToken as string;
    const adminId = boot.json().user.id as string;

    // Anonymous with forged admin headers is rejected (401)
    const forged = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: {
        "x-user-role": "admin",
        "x-user-id": adminId,
        "x-internal-tester": "true",
      },
    });
    expect(forged.statusCode).toBe(401);

    // Cannot disable the last active admin
    const disableLast = await app.inject({
      method: "POST",
      url: `/api/admin/users/${adminId}/disable`,
      headers: { cookie: adminCookie, "x-csrf-token": adminCsrf },
    });
    expect(disableLast.statusCode).toBe(409);
    expect(disableLast.json().code).toBe("LAST_ADMIN_PROTECTED");

    // Admin creates a viewer user
    const createViewer = await app.inject({
      method: "POST",
      url: "/api/admin/users",
      headers: { cookie: adminCookie, "x-csrf-token": adminCsrf },
      payload: {
        name: "Regular Viewer",
        email: "viewer@example.com",
        password: "ViewerPassword!2026",
        role: "viewer",
      },
    });
    expect(createViewer.statusCode).toBe(201);
    const viewerId = createViewer.json().user.id as string;

    // Viewer logs in
    const viewerLogin = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: {
        email: "viewer@example.com",
        password: "ViewerPassword!2026",
      },
    });
    expect(viewerLogin.statusCode).toBe(200);
    const viewerCookie = extractCookieValue(viewerLogin.headers["set-cookie"]);

    // Viewer cannot access admin endpoints (403)
    const viewerAdminAttempt = await app.inject({
      method: "GET",
      url: "/api/admin/users",
      headers: { cookie: viewerCookie },
    });
    expect(viewerAdminAttempt.statusCode).toBe(403);

    // Admin disables viewer -> viewer's existing session is immediately revoked and re-login blocked
    const disableViewer = await app.inject({
      method: "POST",
      url: `/api/admin/users/${viewerId}/disable`,
      headers: { cookie: adminCookie, "x-csrf-token": adminCsrf },
    });
    expect(disableViewer.statusCode).toBe(200);

    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/auth/me",
          headers: { cookie: viewerCookie },
        })
      ).statusCode,
    ).toBe(401);

    expect(
      (
        await app.inject({
          method: "POST",
          url: "/api/auth/login",
          payload: {
            email: "viewer@example.com",
            password: "ViewerPassword!2026",
          },
        })
      ).statusCode,
    ).toBe(403);

    await app.close();
  });

  it("handles dual-mode password recovery, anti-enumeration, atomic single-use reset, and brute-force rate limiting", async () => {
    const sentEmails: Array<{ to: string; resetUrl: string }> = [];
    const mailer: PasswordResetMailer = {
      async sendPasswordResetEmail(input) {
        sentEmails.push({ to: input.to, resetUrl: input.resetUrl });
      },
    };

    const repo = new InMemoryIdentityRepository();
    const svc = new IdentityService(repo, {
      mailer,
      publicBaseUrl: "https://events.trusted.example",
    });
    const app = buildServer({ identityService: svc });

    const boot = await app.inject({
      method: "POST",
      url: "/api/auth/bootstrap",
      payload: {
        name: "Recovery Admin",
        email: "recover@example.com",
        password: "OriginalPassword!2026",
      },
    });
    const sessionCookie = extractCookieValue(boot.headers["set-cookie"]);

    // Anti-enumeration: identical 200 response for existing and non-existing email; Host header ignored
    const forgotExisting = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      headers: { host: "evil-phishing.example" },
      payload: { email: "recover@example.com" },
    });
    const forgotMissing = await app.inject({
      method: "POST",
      url: "/api/auth/forgot-password",
      payload: { email: "nobody@example.com" },
    });
    expect(forgotExisting.statusCode).toBe(200);
    expect(forgotMissing.statusCode).toBe(200);
    expect(forgotExisting.json().message).toBe(forgotMissing.json().message);

    expect(sentEmails).toHaveLength(1);
    expect(sentEmails[0]!.resetUrl).toContain(
      "https://events.trusted.example/reset-password?token=",
    );
    expect(sentEmails[0]!.resetUrl).not.toContain("evil-phishing.example");

    const resetToken = new URL(sentEmails[0]!.resetUrl).searchParams.get(
      "token",
    )!;

    // Concurrent reset race with same token: only one succeeds, others fail (400)
    const [reset1, reset2] = await Promise.all([
      app.inject({
        method: "POST",
        url: "/api/auth/reset-password",
        payload: { token: resetToken, newPassword: "BrandNewPassword!2026" },
      }),
      app.inject({
        method: "POST",
        url: "/api/auth/reset-password",
        payload: { token: resetToken, newPassword: "OtherNewPassword!2026" },
      }),
    ]);
    expect([reset1.statusCode, reset2.statusCode].sort()).toEqual([200, 400]);

    // Token reuse rejected
    const reuse = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: { token: resetToken, newPassword: "ThirdNewPassword!2026" },
    });
    expect(reuse.statusCode).toBe(400);

    // Previous session was revoked on password reset
    expect(
      (
        await app.inject({
          method: "GET",
          url: "/api/auth/me",
          headers: { cookie: sessionCookie },
        })
      ).statusCode,
    ).toBe(401);

    // CLI local recovery works without SMTP
    const cliResult = await svc.cliRecoverUser("recover@example.com");
    expect(cliResult.resetToken.length).toBeGreaterThan(20);
    const cliReset = await app.inject({
      method: "POST",
      url: "/api/auth/reset-password",
      payload: {
        token: cliResult.resetToken,
        newPassword: "CliRecoveredPassword!2026",
      },
    });
    expect(cliReset.statusCode).toBe(200);

    // Brute-force login rate limit -> 429
    let got429 = false;
    for (let i = 0; i < 12; i += 1) {
      const attempt = await app.inject({
        method: "POST",
        url: "/api/auth/login",
        remoteAddress: "198.51.100.77",
        payload: {
          email: "recover@example.com",
          password: "WrongAttemptPassword!2026",
        },
      });
      if (attempt.statusCode === 429) {
        got429 = true;
        break;
      }
    }
    expect(got429).toBe(true);

    await app.close();
  });

  it("does not spend per-identifier login quota once the client IP is rate limited", async () => {
    const app = buildServer({
      identityService: new IdentityService(new InMemoryIdentityRepository()),
    });
    const admin = await bootstrapAdminSession(app);
    const login = (remoteAddress: string, email: string, password: string) =>
      app.inject({
        method: "POST",
        url: "/api/auth/login",
        remoteAddress,
        payload: { email, password },
      });
    const wrong = "WrongAttemptPassword!2026";

    for (let i = 0; i < 10; i += 1)
      await login("198.51.100.20", `nobody${i}@example.com`, wrong);
    // Blocked IP keeps hammering the victim identifier.
    for (let i = 0; i < 10; i += 1)
      expect(
        (await login("198.51.100.20", admin.email, wrong)).statusCode,
      ).toBe(429);
    // The victim can still sign in from another address.
    const ok = await login("198.51.100.21", admin.email, "AdminPassword#2026!");
    expect(ok.statusCode).toBe(200);

    await app.close();
  });

  it("fails closed (503) when identity persistence is unavailable and preserves public participation", async () => {
    const app = buildServer({ identityService: null });

    const bootStatus = await app.inject({
      method: "GET",
      url: "/api/auth/bootstrap/status",
    });
    expect(bootStatus.statusCode).toBe(503);
    expect(bootStatus.json().code).toBe("IDENTITY_PERSISTENCE_UNAVAILABLE");

    const loginRes = await app.inject({
      method: "POST",
      url: "/api/auth/login",
      payload: { email: "a@b.com", password: "SomePassword!2026" },
    });
    expect(loginRes.statusCode).toBe(503);

    // Public catalog and presentations remain unaffected (no login wall for audience)
    const toolsRes = await app.inject({ method: "GET", url: "/api/tools" });
    expect(toolsRes.statusCode).toBe(200);

    await app.close();
  });
});
