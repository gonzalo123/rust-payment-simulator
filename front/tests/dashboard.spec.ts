import { expect, test } from "@playwright/test";
test("live payments, shared controls and merchant search", async ({
  page,
  request,
}) => {
  const url = process.env.BASE_URL || "http://127.0.0.1:8080";
  const control = url + "/api/traffic";
  expect((await request.put(control, { data: { rate: 99999 } })).status()).toBe(
    422,
  );
  await request.put(control, { data: { rate: 100 } });
  try {
    await page.goto(url, { waitUntil: "domcontentloaded" });
    await expect(page.getByText("Connected")).toBeVisible();
    await expect(page.locator("tbody tr")).toHaveCount(6);
    const latest = page.locator("tbody tr:first-child td:nth-child(2)");
    const first = await latest.innerText();
    await expect(latest).not.toHaveText(first);
    await page.getByLabel("Traffic limit").selectOption("1000");
    await expect
      .poll(async () =>
        Number(await page.locator(".metric strong").last().innerText()),
      )
      .toBeGreaterThan(100);
    await page.getByRole("button", { name: "Pause" }).click();
    await expect(page.getByRole("button", { name: "Resume" })).toBeVisible();
    await page.getByText("View all").click();
    await expect(page.locator("tbody tr")).toHaveCount(50);
    const merchant = await page.locator("tbody td").first().innerText();
    await page.getByLabel("Search payments").fill(merchant);
    await expect(
      page.locator("tbody tr").filter({ hasNotText: merchant }),
    ).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByRole("button", { name: "Overview" }).click();
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(390);
    await page.getByRole("button", { name: "Resume" }).click();
    await expect(page.getByRole("button", { name: "Pause" })).toBeVisible();
  } finally {
    await request.put(control, { data: { rate: 100 } });
  }
});
