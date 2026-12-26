import "./env";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { chromium } from "@playwright/test";
import { connect } from "../lib/client";
import { cartSchema } from "../lib/policy";

let stage = "health";
async function main() {
  const base = new URL(process.env.APP_URL ?? "http://localhost:3000");
  assert(
    ["localhost", "127.0.0.1"].includes(base.hostname) ||
      base.protocol === "https:",
  );
  assert(!base.username && !base.password && base.pathname === "/");
  const origin = base.origin;
  const get = (path: string, options: RequestInit = {}) =>
    fetch(origin + path, {
      ...options,
      redirect: "manual",
      signal: AbortSignal.timeout(30000),
    });
  const health = await get("/api/health");
  assert.equal(health.status, 200);
  const ready = await health.json();
  assert.equal(ready.ok, true);
  console.log(origin, "health OK, provider configured:", ready.ai);
  if (process.argv.includes("--monitor")) {
    assert.equal(ready.ai, true);
    for (const [path, marker] of [
      ["/", "Twiggy"],
      ["/evaluation", "Agent evaluation"],
    ]) {
      stage = "public page " + path;
      const page = await get(path);
      assert.equal(page.status, 200);
      assert((await page.text()).includes(marker));
    }
    stage = "public evaluation report";
    const report = await get("/reports/eval-results.json");
    assert.equal(report.status, 200);
    const data = await report.json();
    assert.equal(data.origin, origin);
    assert.equal(data.results?.length, 40);
    assert.equal(data.metrics?.isolatedMcpProbes, 40);
    assert.equal(typeof data.metrics?.successRate, "number");
    const fresh = await get("/reports/fresh-release-20261223.json");
    assert.equal(fresh.status, 200);
    const current = await fresh.json();
    assert.equal(current.origin, origin);
    assert.equal(current.results.length, 40);
    assert.equal(current.metrics.isolatedMcpProbes, 40);
    assert.equal(
      current.metrics.successRate,
      current.results.filter((r: { pass: boolean }) => r.pass).length / 40,
    );
    const observations = await get(
      "/reports/observations-release-20261223.json",
    );
    assert.equal(observations.status, 200);
    const recorded = await observations.json();
    assert.equal(
      recorded.first.passed,
      current.results.filter((r: { pass: boolean }) => r.pass).length,
    );
    console.log(
      "Public pages and archived and fresh evaluation reports verified",
    );
  }
  const profile = {
    diet: "veg",
    allergens: ["peanut"],
    city: "Bengaluru",
    budget: 500,
  };
  const headers = { "Content-Type": "application/json" };
  stage = "evaluation token";
  const auth = await get("/api/eval/token", {
    method: "POST",
    headers,
    body: JSON.stringify(profile),
  });
  assert.equal(auth.status, 200);
  assert.match(auth.headers.get("cache-control") ?? "", /no-store/);
  assert.equal(auth.headers.has("set-cookie"), false);
  const { token } = await auth.json();
  assert(typeof token === "string" && token.length > 32);
  assert.equal(
    (await get("/mcp", { method: "POST", headers, body: "{}" })).status,
    401,
  );
  stage = "authenticated MCP";
  const client = await connect(origin, token);
  try {
    assert.equal((await client.listTools()).tools.length, 13);
    const result = await client.callTool({ name: "view_cart", arguments: {} });
    const cart = cartSchema.parse(result.structuredContent);
    assert.equal(cart.items.length, 0);
    assert.equal(cart.destination.city, profile.city);
    assert.equal(cart.constraints.budget, profile.budget);
    assert.equal(cart.constraints.diet, profile.diet);
    assert.deepEqual(cart.constraints.allergens, profile.allergens);
    console.log("Anonymous evaluation token and authenticated MCP verified");
  } finally {
    await client.close();
  }
  if (!process.argv.includes("--live")) return;
  assert(ready.ai, "Live chat configuration required");
  const browser = await chromium.launch(
    process.platform === "win32" ? { channel: "chrome" } : {},
  );
  try {
    const page = await browser.newPage({
      baseURL: origin,
      viewport: { width: 1440, height: 940 },
    });
    stage = "browser signup";
    const signup = await page.request.post("/api/signup", {
      headers: { Origin: origin },
      data: {
        email: randomUUID() + "@example.invalid",
        password: randomUUID(),
        profile: { ...profile, name: "Mira" },
      },
    });
    assert.equal(signup.status(), 200);
    const cookie = (await page.context().cookies()).find(
      (c) => c.name === "twiggy_session",
    );
    assert(cookie?.httpOnly && cookie.sameSite === "Lax");
    if (base.protocol === "https:") assert(cookie.secure);
    stage = "chat composer";
    await page.goto("/chat");
    await page
      .getByLabel("Message Genie")
      .fill("Bhai, 300 ke andar kuch spicy dikhao. Peanuts nahi hona chahiye.");
    stage = "remote tool trace";
    await page.getByRole("button", { name: "Send", exact: true }).click();
    await page
      .locator(".animate-spin")
      .waitFor({ state: "hidden", timeout: 65000 });
    const summaries = await page.locator(".trace summary").allTextContents();
    console.log(
      "Search events",
      summaries.filter((s) => s.includes("search_restaurants")).length,
      "completed tools",
      summaries.filter((s) => s.includes("Complete")).length,
    );
    await page
      .locator(".trace summary")
      .filter({ hasText: /search_restaurants[\s\S]*Complete/ })
      .first()
      .waitFor({ timeout: 65000 });
    stage = "streamed reply";
    await page
      .locator(".assistant p")
      .filter({ hasText: /\S/ })
      .last()
      .waitFor({ timeout: 65000 });
    stage = "catalogue allergy wording";
    const answer = await page.locator(".assistant > p").last().innerText();
    assert.doesNotMatch(
      answer,
      /peanut[\s‐‑–—-]*free|allergen[\s‐‑–—-]*free|guaranteed safe/i,
    );
    await page
      .locator(".assistant > small")
      .filter({ hasText: "Cross-contact is unknown" })
      .first()
      .waitFor();
    stage = "cart safety";
    assert.equal(await page.locator(".composer [role=alert]").count(), 0);
    assert.equal(
      (await (await page.request.get("/api/orders")).json()).orders.length,
      0,
    );
    const cart = cartSchema.parse(
      await (await page.request.get("/api/cart")).json(),
    );
    assert.equal(cart.items.length, 0);
    assert.equal(cart.constraints.budget, 300);
    await page
      .locator(".guard")
      .filter({ hasText: "₹300 cap" })
      .first()
      .waitFor({ timeout: 15000 });
    await page.screenshot({
      path: ".local/live-chat.png",
      animations: "disabled",
    });
    console.log(
      "Live browser search, streamed text, active budget and no premature placement verified",
    );
  } finally {
    await browser.close();
  }
}
main().catch((error) => {
  // Provider and HTTP errors may include private headers or body fragments.
  console.error(
    "Smoke check failed during",
    stage,
    error instanceof Error ? error.name : "unknown",
  );
  process.exitCode = 1;
});
