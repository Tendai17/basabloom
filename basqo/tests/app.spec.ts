import { test, expect } from "@playwright/test";
for (const width of [360, 390, 768, 1440])
  test("layout " + width, async ({ page }) => {
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    await page.setViewportSize({ width, height: 950 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(".hero")).toBeVisible();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: "test-results/" + width + ".png" });
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await page.getByPlaceholder("What do you need done?").fill("Harare");
    await page.keyboard.press("Enter");
    await expect(
      page.getByRole("heading", { name: "Find services" }),
    ).toBeVisible();
    expect(errors).toEqual([]);
  });
test("join and publish", async ({ page }) => {
  await page.goto("/jobs/new/standard");
  await page.locator("main").getByText("Join free").click();
  for (const [name, v] of Object.entries({
    name: "Test client",
    email: crypto.randomUUID() + "@example.com",
    password: crypto.randomUUID(),
  }))
    await page.locator("[name=" + name + "]").fill(v);
  await page.locator("form button").click();
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await page.getByText("Continue").click();
  await page.locator("[name=area]").fill("Harare");
  await page.getByText("Save profile").click();
  for (const [name, v] of Object.entries({
    title: "Sample photograph",
    scope: "Outdoor portrait",
    delivery: "Friday",
    cents: "45",
  }))
    await page.locator("[name=" + name + "]").fill(v);
  await page.getByRole("button", { name: "Preview" }).click();
  await page.getByText("Confirm and publish").click();
  await expect(page.getByText("Manage job")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Manage job")).toBeVisible();
});
test("offline navigation and reconnect", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  await page.reload();
  await context.setOffline(true);
  await page.goto("/jobs");
  await expect(page.locator("h1")).toContainText("offline");
  await context.setOffline(false);
  await page.reload();
  await expect(page.locator("h1")).toHaveText("Find work");
});
