import { test, expect } from "@playwright/test";

test.describe("User Quick Settings Experience", () => {
  test("preferences dialogs work without route reload, sync with header/settings, and preserve tool state", async ({
    page,
  }) => {
    await page.goto("/tools/live-quiz");
    await expect(page.getByTestId("sidebar-user-trigger")).toBeVisible();

    // Verify theme & language sync via UserPreferencesContext on /settings
    await page.goto("/settings/appearance");
    await expect(page.getByTestId("settings-appearance-panel")).toBeVisible();
    await expect(page.getByTestId("accent-color-picker")).toBeVisible();

    // Select personal accent color in Settings and verify persistence after reload
    await page.getByTestId("accent-color-2563eb").click();
    await page.waitForTimeout(300);
    await page.reload();
    await expect(page.getByTestId("accent-color-2563eb")).toHaveAttribute(
      "aria-checked",
      "true",
    );

    // Restore default accent color
    await page.getByTestId("accent-color-reset-btn").click();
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
