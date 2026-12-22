import { NextRequest } from "next/server";
import { z } from "zod";
import { and, eq, gt } from "drizzle-orm";
import { db } from "@/lib/db";
import { groups, dishes } from "@/lib/schema";
import {
  origin,
  bodyOf,
  session,
  secret,
  digest,
  failure,
  throttle,
} from "@/lib/auth";
import { locked, save, search } from "@/lib/commerce";
import { check } from "@/lib/policy";
export async function POST(req: NextRequest) {
  try {
    origin(req);
    const body = z
      .strictObject({
        invite: z.string().length(43).optional(),
        revoke: z.boolean().optional(),
        name: z.string().trim().min(1).max(24).optional(),
        dish_id: z
          .string()
          .regex(/^D\d{4}$/)
          .optional(),
      })
      .parse(await bodyOf(req));
    if (!body.invite) {
      const uid = await session(req);
      return Response.json(
        await db.transaction(async (tx) => {
          const x = await locked(tx, uid);
          await tx.delete(groups).where(eq(groups.uid, uid));
          if (body.revoke) return { ok: true };
          check(x.lines.length, "EMPTY", "Add a dish first.");
          const [r] = await tx
            .select()
            .from(dishes)
            .where(eq(dishes.id, x.lines[0].dish_id));
          const invite = secret();
          await tx
            .insert(groups)
            .values({
              uid,
              hash: digest(invite),
              expires: new Date(Date.now() + 3600000),
              restaurant: r.restaurant,
            });
          return { invite };
        }),
      );
    }
    await throttle(req, "guest", 60);
    const hash = digest(body.invite);
    const where = and(eq(groups.hash, hash), gt(groups.expires, new Date()));
    return Response.json(
      await db.transaction(async (tx) => {
        const [g] = await tx.select().from(groups).where(where);
        check(g, "INVITE", "Invitation expired or revoked.", 404);
        const x = await locked(tx, g.uid);
        const [fresh] = await tx.select().from(groups).where(where);
        check(fresh, "INVITE", "Invitation expired or revoked.", 404);
        const available = await search(tx, x, {
          restaurant_id: g.restaurant,
          limit: 25,
        });
        if (!body.dish_id) return available;
        check(
          body.name &&
            available.dishes.some((d) => d.id === body.dish_id) &&
            x.lines.length < 50,
          "LIMIT",
          "Ask the host to review limits and availability.",
        );
        const line = x.lines.find(
          (l) => l.dish_id === body.dish_id && l.participant === body.name,
        );
        if (line) {
          check(line.quantity < 10, "LIMIT", "Guest quantity limit reached.");
          line.quantity++;
        } else
          x.lines.push({
            dish_id: body.dish_id,
            participant: body.name,
            quantity: 1,
          });
        const c = await save(tx, x);
        return { total: c.total };
      }),
    );
  } catch (e) {
    return failure(e);
  }
}
