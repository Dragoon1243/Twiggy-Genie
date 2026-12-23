import { expect, test } from "@playwright/test";

test("public results match the released summary without an account", async ({
  page,
}) => {
  const requests: string[] = [];
  page.on("request", (r) => {
    const path = new URL(r.url()).pathname;
    if (path.startsWith("/api/")) requests.push(path);
  });
  const response = await page.request.get("/reports/eval-results.json");
  expect(response.status()).toBe(200);
  const report = await response.json();
  expect(report.results).toHaveLength(40);
  for (const row of report.results)
    expect(Object.keys(row).sort()).toEqual(["id", "pass", "reason"]);
  const live = await page.request.get("/reports/fresh-release-20261223.json");
  expect(live.status()).toBe(200);
  const fresh = await live.json();
  expect(fresh.results).toHaveLength(40);
  for (const row of fresh.results)
    expect(Object.keys(row).sort()).toEqual(["id", "pass", "reason"]);
  await page.goto("/evaluation");
  await expect(page.locator(".first-pass strong")).toHaveText(
    (fresh.metrics.successRate * 100).toFixed(1) + "%",
  );
  await expect(page.getByText(/Separate rechecks/)).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path:
      "docs/" +
      ((page.viewportSize()?.width ?? 0) < 720 ? "mobile" : "desktop") +
      "-evaluation.png",
    animations: "disabled",
  });
  await expect(
    page.getByRole("heading", { name: "Agent evaluation" }),
  ).toBeVisible();
  await expect(
    page.getByText(report.model, { exact: false }).last(),
  ).toBeVisible();
  if (report.metrics.successRate !== null)
    await expect(page.locator(".earlier strong")).toHaveText(
      (report.metrics.successRate * 100).toFixed(1) + "%",
    );
  if (report.retries?.length) {
    await page.getByText("View retry history").click();
    await expect(page.getByText(/Round 1 ·/)).toBeVisible();
  }
  expect(requests).toEqual([]);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBe(true);
});
