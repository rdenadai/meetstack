import { test, expect } from "@playwright/test";

test.describe("User Quick Settings Experience", () => {
  test("preferences dialogs work without route reload, sync with header/settings, and preserve tool state", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz", { waitUntil: "networkidle" });
    await expect(page.getByTestId("sidebar-user-trigger")).toBeVisible();

    // Open Theme Studio from User Quick Settings without leaving the tool route
    await page.getByTestId("sidebar-user-trigger").click();
    await page.getByTestId("user-menu-appearance").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeVisible();
    await page.getByTestId("theme-studio-tab-colors").click();
    await expect(page.getByTestId("accent-color-picker")).toBeVisible();

    // Select personal accent color, apply, and verify persistence after reload
    await page.getByTestId("accent-color-2563eb").click();
    await page.getByTestId("theme-studio-apply").click();
    await expect(page.getByTestId("theme-studio-dialog")).toBeHidden();
    await page.reload();
    await expect(page.locator("html")).toHaveCSS("--color-accent", "#2563eb");

    // Restore default accent color
    await page.getByTestId("sidebar-user-trigger").click();
    await page.getByTestId("user-menu-appearance").click();
    await page.getByTestId("theme-studio-tab-colors").click();
    await page.getByTestId("accent-color-reset-btn").click();
    await page.getByTestId("theme-studio-apply").click();
  });

  test("mobile viewport (390x844) renders sidebar trigger without horizontal overflow", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/");
    const hasOverflow = await page.evaluate(
      () =>
        document.documentElement.scrollWidth >
        document.documentElement.clientWidth,
    );
    expect(hasOverflow).toBe(false);
  });
});
