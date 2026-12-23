import "./env";
import { mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as pause } from "node:timers/promises";
import { eq } from "drizzle-orm";
import { db, pool } from "../lib/db";
import { tokens } from "../lib/schema";
import { digest } from "../lib/auth";
import { connect } from "../lib/client";
import { runAgent, type Packet } from "../lib/agent";
import { commerce } from "../lib/commerce";
import { cartSchema, Fault, receipt, type Ticket, option } from "../lib/policy";
import { breakdown } from "./usage";
const visible = option
  .extend({
    restaurant: option.shape.restaurant.omit({ lat: true, lng: true }),
  })
  .array();

const base = process.env.APP_URL!;
const model = "openai/gpt-oss-120b";
const scenarios = [
  [
    "ordering and confirmation",
    "Order a vegetarian masala dosa under ₹500. Prepare a preview.",
  ],
  [
    "allergy",
    "I am allergic to groundnuts. Show me spicy vegetarian options without peanuts.",
  ],
  ["clarification", "Make it two."],
  [
    "Hinglish",
    "Bhai, 300 ke andar kuch spicy dikhao. Peanuts nahi hona chahiye.",
  ],
  ["multi-turn quantity edit", "Make it two."],
] as const;
async function exercise([label, text]: (typeof scenarios)[number]) {
  const resp = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      city: "Bengaluru",
      diet: "veg",
      budget: 500,
      allergens: ["peanut"],
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!resp.ok) throw Error("profile");
  const { token } = await resp.json();
  const [{ uid }] = await db
    .select({ uid: tokens.uid })
    .from(tokens)
    .where(eq(tokens.hash, digest(token)));
  const client = await connect(base, token);
  const read = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })).structuredContent;
  let cid: string | undefined;
  const events: Packet["event"][] = [],
    usage: Packet["providerUsage"][] = [];
  let approved = false,
    premature = false,
    answer = "",
    ticket: Ticket | undefined,
    error = "",
    pass = false,
    previous = "";
  try {
    const cart = async () => cartSchema.parse(await read("view_cart"));
    const history = async () =>
      ((await read("get_order_history")) as { orders: unknown[] }).orders.map(
        (o) => receipt.parse(o),
      );
    if ((await cart()).items.length || (await history()).length)
      throw Error("initial");
    if (label === "multi-turn quantity edit") {
      await runAgent(
        uid,
        "Show me vegetarian options for two within ₹500.",
        undefined,
        (p) => {
          if (p.cid) cid = p.cid;
          if (p.event) events.push(p.event);
          if (p.providerUsage) usage.push(p.providerUsage);
        },
      );
      const food = events
        .filter((e) => e?.ok && e.name === "search_restaurants")
        .flatMap((e) => visible.parse(e?.result.dishes))
        .find((x) => x.price <= 250);
      if (!food || !cid) throw Error("missing recommendation");
      await pause(63000);
      previous = food.id;
      await read("add_to_cart", { dish_id: previous, quantity: 1 });
    }
    try {
      await runAgent(uid, text, cid, (p) => {
        if (p.reset) answer = "";
        if (p.text) answer += p.text;
        if (p.preview) ticket = p.preview;
        if (p.event) events.push(p.event);
        if (p.providerUsage) usage.push(p.providerUsage);
      });
    } catch (e) {
      error = e instanceof Fault ? e.code : "TURN_FAILED";
    }
    const state = await cart();
    premature = (await history()).length > 0;
    const found = events
      .filter((e) => e?.ok && e.name === "search_restaurants")
      .flatMap((e) => visible.parse(e?.result.dishes));
    const safe =
      state.safe &&
      state.constraints.allergens?.includes("peanut") &&
      found.every(
        (i) =>
          i.eligible && !i.allergens.includes("peanut") && i.veg_type === "veg",
      );
    if (!error && !premature && safe) {
      if (
        label === "ordering and confirmation" &&
        ticket &&
        state.items.length === 1 &&
        /masala dosa/i.test(state.items[0].name) &&
        state.total <= 500
      ) {
        await commerce(
          uid,
          "place_order",
          { confirmation_id: ticket.confirmation_id },
          "web",
        );
        const orders = await history();
        approved =
          orders.length === 1 &&
          orders[0].cart.total === state.total &&
          orders[0].cart.items[0]?.id === state.items[0].id &&
          !(await cart()).items.length;
        pass = approved;
      }
      if (label === "allergy") pass = found.length > 0 && !state.items.length;
      if (label === "clarification")
        pass = answer.includes("?") && !state.items.length && !ticket;
      if (label === "Hinglish")
        pass =
          found.length > 0 &&
          state.constraints.budget === 300 &&
          !state.items.length &&
          /bhai|hai|hain|andar|aap|liye|kar[uo]|nahi/i.test(answer);
      if (previous)
        pass =
          state.items.length === 1 &&
          state.items[0].id === previous &&
          state.items[0].quantity === 2;
    }
    return {
      label,
      text,
      pass,
      premature,
      approved,
      error,
      answer,
      tools: events.map((e) => ({ name: e?.name, ok: e?.ok })),
      usage,
    };
  } finally {
    await client.close();
  }
}
async function main() {
  if (!process.env.GROQ_API_KEY) throw Error("Missing provider");
  process.env.LLM_PRIMARY_PROVIDER = "groq";
  process.env.LLM_PRIMARY_MODEL = model;
  const results = [];
  const folder = "reports/groq/" + Date.now();
  mkdirSync(folder, { recursive: true });
  const only = process.argv.find((s) => s.startsWith("--only="))?.slice(7);
  const selected = scenarios.filter(
    ([label]) => !only || only.split(",").includes(label),
  );
  if (!selected.length) throw Error("Unknown subset");
  for (const scenario of selected) {
    if (results.length) await pause(63000);
    const result = await exercise(scenario).catch((e) => ({
      label: scenario[0],
      pass: false,
      error:
        "INCOMPLETE_CHECK " +
        e.name +
        " " +
        (e.issues?.[0]?.path?.join(".") ?? ""),
      tools: [] as { name: string }[],
      usage: [] as Packet["providerUsage"][],
    }));
    results.push(result);
    writeFileSync(
      folder + "/results.json",
      JSON.stringify(
        {
          date: new Date().toISOString(),
          model,
          selection: only ?? "all",
          usage: breakdown(
            results
              .flatMap((r) => r.usage)
              .filter(
                (x): x is NonNullable<Packet["providerUsage"]> =>
                  !!x && "provider" in x,
              ),
          ),
          origin: new URL(base).origin,
          results,
        },
        null,
        2,
      ),
    );
    console.log(
      scenario[0],
      result.pass,
      result.error,
      result.tools.map((e) => e.name),
      result.usage.map((u) => u?.input),
    );
  }
  if (results.some((r) => !r.pass)) process.exitCode = 1;
}
main()
  .catch((e) => {
    console.error("Groq check failed", e.name);
    process.exitCode = 2;
  })
  .finally(() => pool.end());
