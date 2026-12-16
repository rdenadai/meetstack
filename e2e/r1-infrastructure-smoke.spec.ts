import { expect, test } from "@playwright/test";

test(
  "R1 isolated web and API smoke",
  { tag: "@local-application" },
  async ({ page, request }) => {
    await expect((await request.get("/health/ready")).status()).toBe(200);
    await page.goto("/");
    await expect(page).toHaveTitle(/MeetStack/i);
    await expect(page.locator("body")).not.toBeEmpty();
  },
);
