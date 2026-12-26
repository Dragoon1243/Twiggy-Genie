import { test, expect } from "@playwright/test";
import { randomUUID } from "node:crypto";

test("rejects oversized profiles, invalid diets and forged identities", async ({
  request,
}) => {
  const profile = { city: "Mumbai", diet: "veg", allergens: ["milk"] };
  for (const [extra, status] of [
    [{ user_id: randomUUID() }, 400],
    [{ diet: "any" }, 400],
    [{ budget: -1 }, 400],
    [{ name: "x".repeat(2500) }, 413],
  ] as const) {
    const r = await request.post("/api/eval/token", {
      data: { ...profile, ...extra },
    });
    expect(r.status()).toBe(status);
    expect(await r.json()).not.toHaveProperty("token");
  }
  expect((await request.get("/api/chats")).status()).toBe(401);
});

test("speech fallback, transcript review and polling after a dropped stream", async ({
  page,
  baseURL,
}) => {
  const auth = await page.request.post("/api/signup", {
    headers: { Origin: baseURL! },
    data: {
      profile: { name: "Voice", city: "Mumbai", diet: "veg", allergens: [] },
      email: randomUUID() + "@example.invalid",
      password: randomUUID(),
    },
  });
  expect(auth.status()).toBe(200);
  let carts = 0,
    sent = 0;
  page.on("request", (r) => {
    if (new URL(r.url()).pathname === "/api/cart") carts++;
  });
  // Force browser speech controls on even when the test server has no model.
  await page.route("**/api/profile", async (route) => {
    const response = await route.fetch();
    await route.fulfill({
      response,
      json: { ...(await response.json()), ai: true },
    });
  });
  await page.route("**/api/chat", (route) => {
    sent++;
    return route.abort();
  });
  await page.route("**/api/stream", (route) => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(window, "webkitSpeechRecognition", {
      configurable: true,
      value: undefined,
    });
  });
  await page.clock.setFixedTime(new Date("2026-12-21T03:00:00Z"));
  await page.goto("/chat");
  await page.getByRole("button", { name: /For breakfast/ }).click();
  await expect(page.getByLabel("Message Genie")).toHaveValue(
    "Show me South Indian options for breakfast",
  );
  await page.clock.setFixedTime(new Date("2026-12-21T15:00:00Z"));
  await page.reload();
  await page.getByRole("button", { name: /For dinner/ }).click();
  await expect(page.getByLabel("Message Genie")).toHaveValue(
    "Show me Biryani options for dinner",
  );
  await page.getByLabel("Message Genie").clear();
  const initialReads = carts;
  const voice = page.getByLabel("Voice language");
  await expect(voice).toBeVisible();
  expect(
    await voice.evaluate((element) => element.clientWidth),
  ).toBeGreaterThanOrEqual(48);
  const dictate = page.getByRole("button", { name: "Dictate" });
  await dictate.click();
  await expect(page.locator(".composer").getByRole("alert")).toHaveText(
    /unavailable here/,
  );
  await page.evaluate(() => {
    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: class {
        onerror!: () => void;
        onend!: () => void;
        start() {
          queueMicrotask(() => {
            this.onerror();
            this.onend();
          });
        }
      },
    });
  });
  await dictate.click();
  await expect(page.locator(".composer").getByRole("alert")).toHaveText(
    /permissions/,
  );
  await page.evaluate(() => {
    Object.defineProperty(window, "SpeechRecognition", {
      configurable: true,
      value: class {
        onresult!: (event: unknown) => void;
        onend!: () => void;
        start() {
          queueMicrotask(() => {
            this.onresult({ results: [[{ transcript: "Isko do kar do" }]] });
            this.onend();
          });
        }
      },
    });
  });
  await dictate.click();
  await expect(page.getByLabel("Message Genie")).toHaveValue("Isko do kar do");
  await expect(page.locator(".composer").getByRole("alert")).toHaveText(
    /Review your transcript/,
  );
  await page.getByLabel("Message Genie").fill("Edited safely");
  await expect
    .poll(() => carts, { timeout: 22000 })
    .toBeGreaterThan(initialReads);
  expect(sent).toBe(0);
  expect(
    (await (await page.request.get("/api/cart")).json()).items,
  ).toHaveLength(0);

  // Exercise the real Read aloud control with a synthetic conversation.
  // Capture dispatch to Web Speech without playing audio on the host.
  const content = "Review your cart before checkout.";
  await page.route("**/api/chats?id=*", (route) =>
    route.fulfill({
      json: [
        { role: "assistant", content },
        { role: "assistant", content: "These options are peanut-free." },
      ],
    }),
  );
  await page.goto("/chat/" + randomUUID());
  await page.getByLabel("Voice language").selectOption("hi-IN");
  await page.evaluate(() => {
    window.speechSynthesis.speak = (utterance) => {
      document.body.dataset.readAloud = utterance.lang + "|" + utterance.text;
    };
  });
  const speech = page.getByRole("button", { name: "Read aloud" });
  await expect(page.locator(".assistant")).toHaveCount(2);
  await expect(page.locator(".assistant").last()).not.toContainText(
    "peanut-free",
  );
  await expect(page.locator(".assistant").last()).toContainText(
    "Cross-contact is unknown",
  );
  await speech.last().click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-read-aloud",
    /cannot confirm that an allergen is absent/,
  );
  await speech.first().click();
  await expect(page.locator("body")).toHaveAttribute(
    "data-read-aloud",
    "hi-IN|" + content,
  );
  expect(sent).toBe(0);
});
