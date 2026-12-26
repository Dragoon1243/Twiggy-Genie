import { afterAll, afterEach, expect, test, vi } from "vitest";
import { unsupportedAssurance, catalogueNotice } from "../lib/allergy-language";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { runAgent, type Packet } from "../lib/agent";
import { primary, fallback, retryable } from "../lib/providers";
import { db, pool } from "../lib/db";
import { users, messages } from "../lib/schema";
import { createUser } from "../lib/auth";
import { destination } from "../lib/types";
import { commerce } from "../lib/commerce";
import { matches } from "../lib/spec";
import { cartSchema } from "../lib/policy";

afterAll(() => pool.end());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
test("legacy setup, explicit opt-in and provider-specific credentials", () => {
  vi.stubEnv("LLM_PROVIDER", "gemini");
  vi.stubEnv("LLM_MODEL", "legacy");
  vi.stubEnv("LLM_API_KEY", "fake-gemini");
  vi.stubEnv("LLM_PRIMARY_PROVIDER", "");
  vi.stubEnv("LLM_PRIMARY_MODEL", "");
  vi.stubEnv("LLM_FALLBACK_PROVIDER", "groq");
  vi.stubEnv("LLM_FALLBACK_MODEL", "openai/gpt-oss-120b");
  vi.stubEnv("GROQ_API_KEY", "");
  expect(primary()?.model).toBe("legacy");
  expect(fallback()).toBeUndefined();
  vi.stubEnv("LLM_PRIMARY_PROVIDER", "groq");
  expect(primary()).toBeUndefined();
  vi.stubEnv("GROQ_API_KEY", "fake-groq");
  expect(primary()?.apiKey).toBe("fake-groq");
  expect(fallback()).toBeUndefined();
  for (const code of [
    "MODEL_HTTP_401",
    "MODEL_HTTP_400",
    "INVALID_TOOL",
    "INPUT",
    "CONFIRMATION",
  ])
    expect(retryable(code)).toBe(false);
});

test("menu labels are distinct from allergy guarantees and delivery prices", () => {
  for (const claim of [
    "Peanut-free",
    "**peanut**‑free",
    "dairy free",
    "This contains no shellfish",
    "No risk of cross-contact",
    "Safe for your allergy",
    "Allow soy instead",
    "Gluten–free",
    "allergen free",
  ])
    expect(unsupportedAssurance(claim), claim).toBe(true);
  for (const fact of [
    catalogueNotice,
    "The menu does not list peanut.",
    "No allergens listed",
    "Free delivery",
    "Your ₹300 cap still applies.",
  ])
    expect(unsupportedAssurance(fact), fact).toBe(false);
});
type Step =
  | number
  | "timeout"
  | "overclaim"
  | "broken"
  | "answer"
  | "invalid"
  | "search"
  | "edit"
  | "preview"
  | "empty"
  | "repeat";
function response(step: Step, groq: boolean, id: string) {
  if (typeof step === "number")
    return Response.json(
      { error: { message: "provider is unavailable", code: step } },
      { status: step },
    );
  if (step === "timeout") throw new DOMException("deadline", "TimeoutError");
  const stream = (parts: unknown[]) =>
    new Response(
      parts.map((x) => "data: " + JSON.stringify(x) + "\n\n").join("") +
        (groq ? "data: [DONE]\n\n" : ""),
      { headers: { "content-type": "text/event-stream" } },
    );
  const part = (p: object, finish = false) => ({
    candidates: [
      {
        index: 0,
        content: { role: "model", parts: [p] },
        ...(finish ? { finishReason: "STOP" } : {}),
      },
    ],
    usageMetadata: {
      promptTokenCount: 16,
      candidatesTokenCount: 2,
      totalTokenCount: 18,
    },
  });
  if (step === "overclaim" && !groq)
    return stream([
      part({ text: "These are peanut" }),
      part({ text: "‑free and guaranteed safe." }, true),
    ]);
  if (step === "broken")
    return stream([
      part({ text: "Unfinished draft" }),
      { error: { code: 503, message: "unavailable", status: "UNAVAILABLE" } },
    ]);
  const name =
    step === "search" || step === "empty"
      ? "search_restaurants"
      : step === "preview"
        ? "preview_order"
        : "add_to_cart";
  const args =
    step === "empty"
      ? { min_price: 100000 }
      : step === "search"
        ? { budget: 300 }
        : step === "preview"
          ? {}
          : step === "invalid"
            ? { dish_id: "bad", user_id: "fake" }
            : { dish_id: id, quantity: 1 };
  const text =
    step === "overclaim"
      ? "This dish is definitely peanut-free."
      : "Review the cart.";
  if (!groq)
    return stream([
      part(
        step === "answer"
          ? { text }
          : { functionCall: { name, args }, thoughtSignature: "dGVzdA==" },
        true,
      ),
    ]);
  const delta =
    step === "answer" || step === "overclaim"
      ? { content: text }
      : {
          tool_calls: [
            {
              index: 0,
              type: "function",
              id: "call_" + randomUUID(),
              function: { name, arguments: JSON.stringify(args) },
            },
          ],
        };
  return stream([
    {
      id: "chatcmpl-x",
      model: "openai/gpt-oss-120b",
      created: 1,
      object: "chat.completion.chunk",
      choices: [
        {
          index: 0,
          delta,
          finish_reason:
            step === "answer" || step === "overclaim" ? "stop" : "tool_calls",
        },
      ],
      x_groq: {
        usage: { prompt_tokens: 12, completion_tokens: 4, total_tokens: 16 },
      },
    },
  ]);
}

const cases: [string, Step[], Step[], number, number, boolean][] = [
  ["primary succeeds", ["answer"], [], 0, 0, false],
  ["split allergen claim", ["search", "overclaim"], [], 0, 0, false],
  ["fallback allergen claim", [429], ["search", "overclaim"], 0, 0, false],
  ["empty search protects exclusions", ["empty", "answer"], [], 0, 0, false],
  ["empty fallback protects exclusions", [503], ["empty"], 0, 0, false],
  ["verify named kitchen", ["search", "answer"], [], 0, 0, false],
  ["rate limit", [429], ["answer"], 0, 0, false],
  ["temporary failure", [503], ["answer"], 0, 0, false],
  ["timeout", ["timeout"], ["answer"], 0, 0, false],
  ["no second switch", [429], [503], 0, 0, true],
  ["invalid credentials", [401], [], 0, 0, true],
  ["invalid tool input", ["invalid", "answer"], [], 0, 0, true],
  ["after mutation", ["search", "edit", 503], ["preview"], 1, 1, false],
  [
    "fallback tries to repeat edit",
    ["search", "edit", 429],
    ["repeat"],
    1,
    0,
    true,
  ],
  ["after preview", ["search", "edit", "preview", 503], [], 1, 1, false],
  [
    "checkout without extra generation",
    ["search", "edit", "timeout"],
    [],
    1,
    1,
    false,
  ],
  ["backup prepares checkout", [429], ["search", "edit"], 1, 1, false],
  ["partial response", ["broken"], ["answer"], 0, 0, false],
];
test.skipIf(process.env.TEST_AGENT !== "true").each(cases)(
  "provider boundary • %s",
  async (scenario, first, second, quantity, previews, failed) => {
    const uid = await db.transaction((tx) =>
      createUser(
        tx,
        randomUUID() + "@test.invalid",
        destination({
          name: "Fixture",
          address: "Secret Street",
          city: "Bengaluru",
          allergens: ["peanut"],
          diet: "veg",
          budget: 300,
        }),
      ),
    );
    try {
      const item = matches.parse(
        await commerce(uid, "search_restaurants", { budget: 300 }),
      ).dishes[0];
      const native = globalThis.fetch;
      const packets: Packet[] = [],
        prompts: string[] = [],
        providers: string[] = [];
      vi.stubEnv("LLM_PRIMARY_PROVIDER", "gemini");
      vi.stubEnv("LLM_PRIMARY_MODEL", "gemini-3.1-flash-lite");
      vi.stubEnv("LLM_API_KEY", "fake-gemini");
      vi.stubEnv("GROQ_API_KEY", "fake-groq");
      vi.stubEnv("LLM_FALLBACK_PROVIDER", "groq");
      vi.stubEnv("LLM_FALLBACK_MODEL", "openai/gpt-oss-120b");
      let a = 0,
        b = 0,
        reads = 0;
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const url = String(input instanceof Request ? input.url : input);
          const groq = url.startsWith("https://api.groq.com/");
          if (
            !groq &&
            !url.startsWith("https://generativelanguage.googleapis.com/")
          ) {
            if (String(init?.body).includes("view_cart")) reads++;
            return native(input, init);
          }
          prompts.push(String(init?.body));
          providers.push(groq ? "groq" : "gemini");
          return response(
            (groq ? second[b++] : first[a++]) ?? 400,
            groq,
            item.id,
          );
        },
      );
      const task = runAgent(
        uid,
        scenario === "verify named kitchen"
          ? "Order from Lotus Grill 999"
          : [
                "after mutation",
                "fallback tries to repeat edit",
                "after preview",
              ].includes(scenario)
            ? "Add a vegetarian lunch under ₹300"
            : "Order a vegetarian lunch under ₹300",
        undefined,
        (p) => packets.push(p),
      );
      if (failed) await expect(task).rejects.toThrow();
      else await task;
      if (scenario.endsWith("allergen claim")) {
        const copy = packets.map((p) => p.text).join("");
        expect(copy).not.toMatch(/guaranteed|peanut.free/i);
        expect(copy).toContain("do not list peanut");
        expect(copy).toContain("Cross-contact is unknown");
        expect(copy).toContain(item.name);
      }
      if (scenario === "checkout without extra generation") expect(a).toBe(2);
      if (scenario === "verify named kitchen") {
        const lookups = packets.filter(
          (p) => p.event?.name === "search_restaurants",
        );
        expect(lookups).toHaveLength(1);
        expect(lookups[0].event?.result.count).toBe(0);
        expect(prompts[0]).not.toContain('"name":"get_menu"');
      }
      if (
        scenario.includes("protects exclusions") ||
        scenario === "verify named kitchen"
      ) {
        const visible = packets.map((p) => p.text).join("");
        expect(visible).toContain("excluding peanut");
        expect(visible).toContain("same restrictions");
        expect(visible).not.toContain("Review the cart");
        expect(a).toBe(1);
      }
      expect(b).toBe(second.length);
      expect(packets.filter((p) => p.fallback)).toHaveLength(
        second.length ? 1 : 0,
      );
      if (b) expect(reads).toBeGreaterThan(0);
      expect(providers.join(" ")).not.toContain("groq gemini");
      const attempts = packets.flatMap((p) =>
        p.providerUsage ? [p.providerUsage] : [],
      );
      expect(attempts.map((x) => x.provider)).toEqual(
        b ? ["gemini", "groq"] : ["gemini"],
      );
      expect(JSON.stringify(attempts)).not.toMatch(/fake-|Secret Street|@test/);
      for (const prompt of prompts) {
        expect(prompt).not.toMatch(
          /Secret Street|confirmation_id|place_order|cancel_order|fake-gemini|fake-groq/,
        );
        expect(prompt).toContain("peanut");
      }
      const cart = cartSchema.parse(await commerce(uid, "view_cart", {}));
      expect(cart.constraints).toMatchObject({
        budget: 300,
        allergens: ["peanut"],
        diet: "veg",
      });
      expect(cart.items.reduce((n, x) => n + x.quantity, 0)).toBe(quantity);
      expect(packets.filter((p) => p.preview)).toHaveLength(previews);
      expect(await commerce(uid, "get_order_history", {})).toEqual({
        orders: [],
      });
      const replies = (
        await db.select().from(messages).where(eq(messages.uid, uid))
      ).filter((m) => m.role === "assistant");
      expect(replies).toHaveLength(1);
      const preview = packets.find((p) => p.preview)?.preview;
      if (preview) {
        // Only this explicit, subsequent customer action can redeem the ticket.
        const confirm = () =>
          commerce(
            uid,
            "place_order",
            { confirmation_id: preview.confirmation_id },
            "web",
          );
        const results = await Promise.allSettled([
          confirm(),
          confirm(),
          confirm(),
        ]);
        expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
        await expect(confirm()).rejects.toThrow();
        expect(await commerce(uid, "get_order_history", {})).toMatchObject({
          orders: [{ cart: { total: cart.total } }],
        });
      }
      expect(replies[0].content).not.toContain("Unfinished draft");
      if (failed) expect(replies[0].content).toMatch(/Explore|rephrase/);
    } finally {
      await db.delete(users).where(eq(users.id, uid));
    }
  },
  30000,
);
