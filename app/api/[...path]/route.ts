import { NextRequest } from "next/server";
import { eq, and, desc, sql, gt } from "drizzle-orm";
import { z } from "zod";
import {
  session,
  account,
  issue,
  bodyOf,
  throttle,
  evaluate,
  failure,
  origin,
} from "@/lib/auth";
import { db } from "@/lib/db";
import * as s from "@/lib/schema";
import { commerce, locked, save } from "@/lib/commerce";
import { check, Fault } from "@/lib/policy";
import { destination, profile } from "@/lib/types";
import { type Action } from "@/lib/spec";

export const dynamic = "force-dynamic";
const routes: Record<string, Action> = {
  restaurants: "search_restaurants",
  menu: "get_menu",
  "cart/add": "add_to_cart",
  "cart/update": "update_cart_item",
  "cart/remove": "remove_from_cart",
  "cart/clear": "clear_cart",
  cart: "view_cart",
  "orders/preview": "preview_order",
  "orders/place": "place_order",
  "orders/track": "track_order",
  "orders/cancel": "cancel_order",
  orders: "get_order_history",
  preferences: "get_user_preferences",
};
async function api(req: NextRequest) {
  const path = req.nextUrl.pathname.slice(5);
  const post = req.method === "POST";
  const reply = (result: unknown) =>
    Response.json(result, {
      headers: { "Cache-Control": "private, no-store" },
    });
  if (!post && path === "health") {
    const result = await db.execute(
      sql`select (select count(*) from dishes)=3000
             and (select count(*) from restaurants)=120
             and (select count(*) from restaurants where data->>'is_open'='true')=111
             and not exists (select 1 from dishes d left join restaurants r on r.id=d.restaurant where r.id is null)
             as ready`,
    );
    check(result.rows[0]?.ready, "CATALOGUE", "Catalogue seed required.", 503);
    return reply({
      ok: true,
      ai: !!(
        process.env.LLM_API_KEY &&
        process.env.LLM_MODEL &&
        ["gemini", "groq", "openrouter"].includes(
          process.env.LLM_PROVIDER ?? "",
        )
      ),
    });
  }
  if (post && path === "eval/token") {
    await throttle(req, "eval", 120);
    return reply({ token: await evaluate(await bodyOf(req, 2048)) });
  }
  if (post) origin(req);
  if (post && ["signup", "login", "logout"].includes(path)) {
    await throttle(req, "auth", 30);
    return account(path, req, await bodyOf(req, 4096));
  }
  const uid = await session(req);
  const body = post ? await bodyOf(req) : {};
  if (Object.hasOwn(routes, path)) {
    check(
      post || ["cart", "orders", "preferences"].includes(path),
      "METHOD",
      "POST required.",
      405,
    );
    return reply(await commerce(uid, routes[path], body, "web"));
  }
  if (path === "orders/dismiss" && post) {
    const { confirmation_id } = z
      .strictObject({ confirmation_id: z.uuid() })
      .parse(body);
    await db
      .update(s.confirmations)
      .set({ consumed: true })
      .where(
        and(
          eq(s.confirmations.uid, uid),
          eq(s.confirmations.id, confirmation_id),
          eq(s.confirmations.channel, "web"),
        ),
      );
    return reply({ ok: true });
  }
  if (path === "profile") {
    if (post) {
      const p = destination(profile.parse(body));
      await db.transaction(async (tx) => {
        const x = await locked(tx, uid);
        await tx
          .update(s.profiles)
          .set({ data: p, version: x.pv + 1 })
          .where(eq(s.profiles.uid, uid));
        if (x.p.city !== p.city)
          await tx.delete(s.groups).where(eq(s.groups.uid, uid));
      });
    }
    const [me] = await db
      .select({ profile: s.profiles.data, email: s.users.email })
      .from(s.users)
      .innerJoin(s.profiles, eq(s.users.id, s.profiles.uid))
      .where(eq(s.users.id, uid));
    return reply({
      ...me,
      ai: !!(
        process.env.LLM_API_KEY &&
        process.env.LLM_MODEL &&
        ["gemini", "groq", "openrouter"].includes(
          process.env.LLM_PROVIDER ?? "",
        )
      ),
    });
  }
  if (path === "budget" && post) {
    const { budget } = z
      .strictObject({
        budget: z.number().int().positive().max(100000),
        acknowledge: z.literal(true),
      })
      .parse(body);
    return reply(
      await db.transaction(async (tx) => {
        const x = await locked(tx, uid);
        x.limits.budget = budget;
        if (x.p.budget && x.p.budget < budget) {
          x.p.budget = budget;
          await tx
            .update(s.profiles)
            .set({ data: x.p, version: x.pv + 1 })
            .where(eq(s.profiles.uid, uid));
        }
        return save(tx, x, true);
      }),
    );
  }
  if (path === "memory" && post) {
    const choice = z
      .enum(["disable", "enable", "clear"])
      .parse(z.object({ choice: z.string() }).parse(body).choice);
    await db
      .update(s.memory)
      .set(
        choice === "clear"
          ? { since: new Date() }
          : {
              enabled: choice === "enable",
              ...(choice === "enable" ? { since: new Date() } : {}),
            },
      )
      .where(eq(s.memory.uid, uid));
    return reply({ ok: true });
  }
  if (path === "tokens") {
    if (post) {
      const { revoke } = z
        .strictObject({ revoke: z.uuid().optional() })
        .parse(body);
      if (!revoke) return reply({ token: await issue(db, uid) });
      await db
        .delete(s.tokens)
        .where(and(eq(s.tokens.uid, uid), eq(s.tokens.id, revoke)));
    }
    return reply(
      await db
        .select({ id: s.tokens.id, expires: s.tokens.expires })
        .from(s.tokens)
        .where(
          and(
            eq(s.tokens.uid, uid),
            eq(s.tokens.kind, "personal"),
            gt(s.tokens.expires, new Date()),
          ),
        ),
    );
  }
  if (path === "chats" && !post) {
    const cid = req.nextUrl.searchParams.get("id");
    if (!cid)
      return reply(
        await db
          .select({ id: s.conversations.id, title: s.conversations.title })
          .from(s.conversations)
          .where(eq(s.conversations.uid, uid))
          .orderBy(desc(s.conversations.updated))
          .limit(40),
      );
    z.uuid().parse(cid);
    const rows = await db
      .select()
      .from(s.messages)
      .where(and(eq(s.messages.uid, uid), eq(s.messages.cid, cid)))
      .orderBy(desc(s.messages.created))
      .limit(60);
    const events = await db
      .select()
      .from(s.events)
      .where(and(eq(s.events.uid, uid), eq(s.events.cid, cid)))
      .orderBy(s.events.created);
    return reply(
      rows.reverse().map((m) => ({
        role: m.role,
        content: m.content,
        events: events.filter((e) => e.message === m.id).map((e) => e.data),
      })),
    );
  }
  throw new Fault("PATH", "Unknown API route.", 404);
}
export async function GET(req: NextRequest) {
  try {
    return await api(req);
  } catch (e) {
    return failure(e);
  }
}
export const POST = GET;
