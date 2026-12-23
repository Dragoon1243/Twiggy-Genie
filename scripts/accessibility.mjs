// Supplemental review with axe-core.
// Uses synthetic accounts, scoped to the app specified by APP_URL.
import { chromium } from "@playwright/test";
import axe from "axe-core";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

const origin = new URL(process.env.APP_URL ?? "http://localhost:3000").origin;
const browser = await chromium.launch(
  process.platform === "win32" ? { channel: "chrome" } : {},
);
const findings = [];
let screens = 0;
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      baseURL: origin,
      viewport: { width, height: width > 720 ? 940 : 844 },
      reducedMotion: "reduce",
    });
    async function scan(view) {
      await page.evaluate(() => document.fonts.ready);
      if (!(await page.evaluate(() => !!window.axe)))
        await page.addScriptTag({ content: axe.source });
      for (const colorScheme of ["light", "dark"]) {
        await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
        const result = await page.evaluate(async () => {
          const { violations } = await window.axe.run(document, {
            runOnly: {
              type: "tag",
              values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
            },
          });
          return violations.map((v) => ({
            rule: v.id,
            count: v.nodes.length,
            selector: v.nodes[0].target,
          }));
        });
        screens++;
        if (result.length) findings.push({ width, view, colorScheme, result });
      }
    }
    for (const path of ["/", "/login", "/signup", "/evaluation"]) {
      await page.goto(path);
      await page.getByLabel("Theme", { exact: true }).waitFor();
      await scan(path);
    }
    const response = await page.request.post("/api/signup", {
      headers: { Origin: origin },
      data: {
        profile: {
          name: "Demo",
          city: "Bengaluru",
          diet: "veg",
          allergens: [],
        },
        email: randomUUID() + "@example.invalid",
        password: randomUUID(),
      },
    });
    assert.equal(response.status(), 200);
    for (const path of ["/chat", "/profile", "/orders", "/restaurants"]) {
      await page.goto(path);
      await page.locator(".center header").waitFor();
      await page.locator(".skeleton").first().waitFor({ state: "hidden" });
      if (path === "/restaurants")
        await page.locator(".kitchen").first().waitFor();
      await scan(path);
    }
    await page.locator(".kitchen").first().click();
    await page.locator(".dish button").first().waitFor();
    await scan("menu");
    await page.locator(".dish button").first().click();
    await page.getByText("Added to your cart").waitFor();
    if (width < 960) await page.getByLabel("Open cart").click();
    const review = page.getByRole("button", { name: "Review order" });
    await review.waitFor();
    await scan("cart");
    await review.click();
    await page.getByText("Confirm order").waitFor();
    await scan("review");
    await page.keyboard.press("Escape");
    await page.getByText("Confirm order").waitFor({ state: "hidden" });
    await page.close();
  }
} finally {
  await browser.close();
}
console.log(JSON.stringify({ origin, axe: axe.version, screens, findings }));
if (findings.length) process.exitCode = 1;
