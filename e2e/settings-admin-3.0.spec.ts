import { test, expect } from "@playwright/test";

const VIEWPORTS = [
  { name: "desktop-1920", width: 1920, height: 1080 },
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "desktop-1366", width: 1366, height: 768 },
  { name: "tablet-landscape", width: 1024, height: 768 },
  { name: "tablet-portrait", width: 768, height: 1024 },
  { name: "mobile-390", width: 390, height: 844 },
];

test.describe("Settings & Administration 3.0", () => {
  for (const vp of VIEWPORTS) {
    test(`renders settings without horizontal overflow at ${vp.name}`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto("/settings");
      await expect(page.getByTestId("settings-workspace")).toBeVisible();

      const hasOverflow = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth >
          document.documentElement.clientWidth
        );
      });
      expect(hasOverflow).toBe(false);
    });
  }

  test("navigates across personal and info categories via deep links", async ({
    page,
  }) => {
    await page.goto("/settings/appearance");
    await expect(page.getByTestId("settings-workspace")).toBeVisible();

    await page.goto("/settings/profile");
    await expect(
      page
        .getByTestId("settings-profile-panel")
        .or(page.getByTestId("settings-admin-unauthorized")),
    ).toBeVisible();

    await page.goto("/settings/account-security");
    await expect(
      page
        .getByTestId("settings-account-security-panel")
        .or(page.getByTestId("settings-admin-unauthorized")),
    ).toBeVisible();
  });

  test("enforces authentication on admin user and role endpoints", async ({
    request,
  }) => {
    const usersRes = await request.get("/api/admin/users");
    expect(usersRes.status()).toBe(401);

    const rolesRes = await request.get("/api/admin/roles");
    expect(rolesRes.status()).toBe(401);

    const createRoleRes = await request.post("/api/admin/roles", {
      data: {
        slug: "unauth-role",
        displayName: "Unauth",
        permissions: ["users.read"],
      },
    });
    expect([401, 403]).toContain(createRoleRes.status());
  });
});
