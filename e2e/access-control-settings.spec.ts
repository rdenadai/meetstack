import { test, expect } from "@playwright/test";
import { loginTestUser } from "../apps/api/test/helpers/auth-test-helper.js";
import { engagementFixture } from "./helpers/engagement.js";

test.describe("Tool access settings", { tag: "@mocked-functional" }, () => {
  test.beforeEach(async ({ context }) => {
    await context.route("**/socket.io/**", (route) => route.abort());
  });
  const fixture = engagementFixture();

  test.beforeAll(() => fixture.start());
  test.afterAll(() => fixture.close());
  test.beforeEach(async ({ context, baseURL }) => {
    await fixture.forward(context);
    const { email, password } = fixture.credentials;
    const { cookie } = await loginTestUser(fixture.server, email, password);
    const [name, value] = cookie.split("=");
    await context.addCookies([{ name, value, url: baseURL!, httpOnly: true }]);
  });

  for (const feature of [
    "presentations",
    "draws",
    "mascot_racer",
    "quiz",
    "word_cloud",
  ]) {
    test(`${feature} confirms changes and preserves the policy on failure`, async ({
      page,
    }, testInfo) => {
      await page.goto("/settings/security");
      const panel = page.getByTestId("settings-security-panel");
      await page.getByTestId("security-tab-access").click();
      await expect(panel.getByRole("switch")).toHaveCount(5);
      const toggle = panel.locator(
        `[role=switch][aria-describedby="policy-${feature}"]`,
      );
      const original = await toggle.isChecked();
      await toggle.click();
      await expect(toggle).toBeChecked({ checked: !original });
      await expect(panel.getByText(/^(Salvo|Saved)$/)).toBeVisible();
      await page.reload({ waitUntil: "domcontentloaded" });
      await expect(toggle).toBeChecked({ checked: !original });
      if (feature === "presentations") {
        await testInfo.attach("access-settings", {
          body: await panel.screenshot(),
          contentType: "image/png",
        });
      }
      await page.route(
        `**/api/admin/features/${feature}/configuration`,
        (route) => route.fulfill({ status: 503 }),
        { times: 1 },
      );
      await toggle.click();
      await expect(
        panel.getByText(/Falha ao salvar|Save failed/),
      ).toBeVisible();
      await expect(toggle).toBeChecked({ checked: !original });
      await toggle.focus();
      await toggle.press("Space");
      await expect(toggle).toBeChecked({ checked: original });
    });
  }
});
