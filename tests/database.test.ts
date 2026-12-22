import { test, expect, afterAll } from "vitest";
import { randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { db, pool } from "../lib/db";
import { createUser } from "../lib/auth";
import { commerce, locked, tighten } from "../lib/commerce";
import { destination } from "../lib/types";
import * as s from "../lib/schema";
import { matches, preferences } from "../lib/spec";
import { ticket, receipt } from "../lib/policy";
afterAll(() => pool.end());
test.skipIf(process.env.TEST_DATABASE !== "true")(
  "checkout invalidation, group changes, persisted transitions and memory",
  async () => {
    const p = destination({
      name: "test",
      address: "",
      city: "Bengaluru",
      diet: "veg",
      allergens: [],
    });
    const uid = await db.transaction((tx) =>
      createUser(tx, randomUUID() + "@test.invalid", p),
    );
    try {
      const a = matches.parse(await commerce(uid, "search_restaurants", {}))
        .dishes[0];
      const b = matches
        .parse(
          await commerce(uid, "search_restaurants", {
            restaurant_id: a.restaurant_id,
          }),
        )
        .dishes.find((i) => i.id !== a.id)!;
      await commerce(uid, "add_to_cart", { dish_id: a.id });
      await commerce(uid, "update_cart_item", {
        dish_id: a.id,
        quantity: 2,
        replace_with: b.id,
      });
      async function preview() {
        return ticket.parse(await commerce(uid, "preview_order", {}))
          .confirmation_id;
      }
      const expired = await preview();
      await db
        .update(s.confirmations)
        .set({ expires: new Date(0) })
        .where(
          and(eq(s.confirmations.id, expired), eq(s.confirmations.uid, uid)),
        );
      await expect(
        commerce(uid, "place_order", { confirmation_id: expired }),
      ).rejects.toMatchObject({ code: "CONFIRMATION" });
      const old = await preview();
      await db
        .update(s.profiles)
        .set({ version: 2, data: { ...p, address: "Changed" } })
        .where(eq(s.profiles.uid, uid));
      await expect(
        commerce(uid, "place_order", { confirmation_id: old }),
      ).rejects.toMatchObject({ code: "CONFIRMATION" });
      const web = ticket.parse(await commerce(uid, "preview_order", {}, "web"));
      await expect(
        commerce(uid, "place_order", { confirmation_id: web.confirmation_id }),
      ).rejects.toMatchObject({ code: "CONFIRMATION" });
      const stale = await preview();
      await tighten(uid, { budget: 2 * b.price });
      await expect(
        commerce(uid, "place_order", { confirmation_id: stale }),
      ).rejects.toMatchObject({ code: "CONFIRMATION" });
      const order = receipt.parse(
        await commerce(uid, "place_order", {
          confirmation_id: await preview(),
        }),
      );
      expect(
        preferences.parse(await commerce(uid, "get_user_preferences", {}))
          .usual[0].id,
      ).toBe(b.id);
      const order_id = order.order_id;
      await db
        .update(s.orders)
        .set({ created: new Date(Date.now() - 250000) })
        .where(and(eq(s.orders.uid, uid), eq(s.orders.id, order_id)));
      for (let i = 0; i < 2; i++) {
        const current = receipt.parse(
          await commerce(uid, "track_order", { order_id }),
        );
        expect(current.status).toBe("DELIVERED");
        expect(current.timeline).toHaveLength(5);
      }
      await expect(
        commerce(uid, "cancel_order", { order_id }),
      ).rejects.toMatchObject({ code: "TOO_LATE" });

      expect(
        (await db.transaction((tx) => locked(tx, uid))).lines,
      ).toHaveLength(0);
    } finally {
      await db.delete(s.users).where(eq(s.users.id, uid));
    }
  },
);
