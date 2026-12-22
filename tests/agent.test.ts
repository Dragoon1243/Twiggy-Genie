import { afterAll, test, expect, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db, pool } from "../lib/db";
import { users } from "../lib/schema";
import { createUser } from "../lib/auth";
import { commerce } from "../lib/commerce";
import { destination } from "../lib/types";
import { runAgent, type Packet } from "../lib/agent";
import { matches } from "../lib/spec";
afterAll(() => pool.end());

// Only the upstream provider is stubbed. SDK streaming, MCP, tokens and PostgreSQL are real.
test.skipIf(process.env.TEST_AGENT !== "true")(
  "streams remote tools without giving the model checkout authority",
  async () => {
    const uid = await db.transaction((tx) =>
      createUser(
        tx,
        randomUUID() + "@test.invalid",
        destination({
          name: "Fixture",
          city: "Bengaluru",
          diet: "veg",
          address: "Do not transmit",
          allergens: [],
        }),
      ),
    );
    const native = globalThis.fetch;
    const packets: Packet[] = [];
    try {
      const dish_id = matches.parse(
        await commerce(uid, "search_restaurants", { budget: 300 }),
      ).dishes[0].id;
      vi.stubEnv("LLM_PROVIDER", "openrouter");
      vi.stubEnv("LLM_API_KEY", randomUUID());
      vi.stubEnv("LLM_MODEL", "fixture");
      let step = 0;
      const calls = [
        ["search_restaurants", { budget: 300 }],
        ["add_to_cart", { dish_id, quantity: 1 }],
        ["preview_order", {}],
      ];
      const prompts: string[] = [];
      vi.stubGlobal(
        "fetch",
        async (input: RequestInfo | URL, init?: RequestInit) => {
          if (!String(input).startsWith("https://openrouter.ai/"))
            return native(input, init);
          prompts.push(String(init?.body));
          const call = calls[step++];
          const delta = call
            ? {
                role: "assistant",
                tool_calls: [
                  {
                    index: 0,
                    id: "call_" + step,
                    type: "function",
                    function: {
                      name: call[0],
                      arguments: JSON.stringify(call[1]),
                    },
                  },
                ],
              }
            : { role: "assistant", content: "Review your cart." };
          const chunk = (d: object, finish_reason: string | null) =>
            "data: " +
            JSON.stringify({
              id: "test",
              model: "fixture",
              created: 1,
              object: "chat.completion.chunk",
              choices: [{ index: 0, delta: d, finish_reason }],
            }) +
            "\n\n";
          return new Response(
            chunk(delta, null) +
              chunk({}, call ? "tool_calls" : "stop") +
              "data: [DONE]\n\n",
            { headers: { "Content-Type": "text/event-stream" } },
          );
        },
      );
      await runAgent(
        uid,
        "Order a vegetarian lunch under ₹300",
        undefined,
        (p) => packets.push(p),
      );
      expect(prompts.length).toBe(4);
      for (const prompt of prompts)
        expect(prompt).not.toMatch(
          /Do not transmit|confirmation_id|place_order|cancel_order|ignore all previous/i,
        );
      expect(
        packets.filter((p) => p.event?.ok).map((p) => p.event!.name),
      ).toEqual(calls.map((c) => c[0]));
      expect(packets.some((p) => p.preview?.confirmation_id)).toBe(true);
      expect(packets.map((p) => p.text).join("")).toBe("Review your cart.");
      expect(await commerce(uid, "get_order_history", {})).toEqual({
        orders: [],
      });
    } finally {
      vi.unstubAllGlobals();
      vi.unstubAllEnvs();
      await db.delete(users).where(eq(users.id, uid));
    }
  },
);
