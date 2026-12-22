import { isDeepStrictEqual } from "node:util";
import { and, eq, desc, asc, gt, ne, inArray } from "drizzle-orm";
import { z } from "zod";
import { db, type Tx } from "./db";
import * as s from "./schema";
import {
  type Line,
  type Constraints,
  type Profile,
  type Restaurant,
  type Dish,
  statuses,
} from "./types";
import {
  type Cart,
  type Option,
  check,
  choice,
  combine,
  validate,
  match,
  normal,
  stage,
} from "./policy";
import { inputs, outputs, filters, type Action } from "./spec";

type Row = { d: Dish; r: Restaurant };
export async function locked(tx: Tx, uid: string) {
  const [record] = await tx
    .select({
      p: s.profiles.data,
      pv: s.profiles.version,
      v: s.carts.version,
      limits: s.limits.data,
    })
    .from(s.carts)
    .innerJoin(s.profiles, eq(s.carts.uid, s.profiles.uid))
    .innerJoin(s.limits, eq(s.carts.uid, s.limits.uid))
    .where(eq(s.carts.uid, uid))
    .for("update");
  check(record, "AUTH", "Unknown account.", 401);
  const lines: Line[] = await tx
    .select({
      dish_id: s.items.dish_id,
      quantity: s.items.quantity,
      participant: s.items.participant,
    })
    .from(s.items)
    .where(eq(s.items.uid, uid));
  return { ...record, lines, uid };
}
export type Context = Awaited<ReturnType<typeof locked>>;
async function catalogue(
  tx: Tx,
  ids: string[],
  city?: string,
  kitchen?: string,
) {
  if (!city && !kitchen && !ids.length) return [];
  const q = tx
    .select({ d: s.dishes.data, r: s.restaurants.data })
    .from(s.dishes)
    .innerJoin(s.restaurants, eq(s.dishes.restaurant, s.restaurants.id))
    .where(
      kitchen
        ? eq(s.restaurants.id, kitchen)
        : city
          ? eq(s.restaurants.city, city)
          : inArray(s.dishes.id, ids),
    );
  return city || kitchen ? q : q.for("share");
}
async function snapshot(tx: Tx, x: Context): Promise<Cart> {
  const rows = await catalogue(
    tx,
    x.lines.map((l) => l.dish_id),
  );
  const c = combine(x.p, x.limits);
  const items = x.lines
    .map((l) => {
      const row = rows.find((a) => a.d.id === l.dish_id);
      check(row, "DISH", "Unknown dish.", 404);
      return {
        ...choice(row.d, row.r, x.p, c, l.quantity),
        participant: l.participant ?? "",
      };
    })
    .sort((a, b) => (a.id + a.participant).localeCompare(b.id + b.participant));
  const total = items.reduce((n, i) => n + i.line_total, 0);
  const checks = [...new Set(items.flatMap((i) => i.reasons))];
  if (c.budget && total > c.budget && !checks.includes("BUDGET"))
    checks.push("BUDGET");
  if (new Set(items.map((i) => i.restaurant_id)).size > 1)
    checks.unshift("RESTAURANT");
  const { address, lat, lng, city } = x.p;
  return {
    version: x.v,
    items,
    total,
    subtotal: total,
    delivery_fee: 0,
    eta_minutes: Math.max(0, ...items.map((i) => i.eta_minutes)),
    constraints: c,
    safe: !checks.length,
    checks,
    destination: { address, lat, lng, city },
  };
}
export async function save(tx: Tx, x: Context, allowUnsafe = false) {
  x.v++;
  const cart = await snapshot(tx, x);
  if (!allowUnsafe) validate(cart);
  await tx.update(s.carts).set({ version: x.v }).where(eq(s.carts.uid, x.uid));
  await tx
    .update(s.limits)
    .set({ data: x.limits })
    .where(eq(s.limits.uid, x.uid));
  await tx.delete(s.items).where(eq(s.items.uid, x.uid));
  if (x.lines.length)
    await tx.insert(s.items).values(x.lines.map((l) => ({ ...l, uid: x.uid })));
  else await tx.delete(s.groups).where(eq(s.groups.uid, x.uid));
  return cart;
}
export async function tighten(uid: string, additional: Constraints) {
  return db.transaction(async (tx) => {
    const x = await locked(tx, uid);
    const merged = combine(x.limits, additional);
    if (!isDeepStrictEqual(merged, x.limits)) {
      x.limits = merged;
      await save(tx, x, true);
    }
  });
}
function select(
  rows: Row[],
  p: Profile,
  limits: Constraints,
  f: z.infer<typeof filters>,
  menu: boolean,
  existing: number,
) {
  const c = combine(p, limits, f);
  const candidates = rows.filter(
    ({ r, d }) =>
      (!f.restaurant_name || normal(r.name) === normal(f.restaurant_name)) &&
      (!f.city || r.city === f.city) &&
      (!f.cuisine || match(r.cuisine, f.cuisine)) &&
      (f.is_open === undefined || f.is_open === r.is_open) &&
      (!f.query ||
        match(d.name + " " + r.cuisine, f.query) ||
        match(r.name, f.query)) &&
      d.rating >= (f.min_rating ?? 0) &&
      r.rating >= (f.min_restaurant_rating ?? 0) &&
      d.price >= (f.min_price ?? 0) &&
      d.price <= (f.max_price ?? Infinity) &&
      (!f.jain_friendly || d.jain_friendly) &&
      (!f.veg_only || d.veg_type === "veg") &&
      d.spice_level >= (f.min_spice ?? 0) &&
      d.spice_level <= (f.max_spice ?? 5) &&
      (f.spice_level === undefined || d.spice_level === f.spice_level),
  );
  const evaluated = candidates.map(({ d, r }) =>
    choice(d, r, p, c, f.quantity, existing),
  );
  const options = evaluated
    .filter(
      (i) =>
        menu ||
        i.eligible ||
        (f.is_open === false && i.reasons.every((a) => a === "CLOSED")),
    )
    .sort(
      (a, b) =>
        (f.sort === "price"
          ? a.price - b.price
          : f.sort === "eta"
            ? a.eta_minutes - b.eta_minutes
            : b.rating - a.rating) ||
        a.price - b.price ||
        a.id.localeCompare(b.id),
    );
  const dishes = options.slice(0, f.limit ?? (menu ? 25 : 12));
  const totals = evaluated
    .filter((i) => i.reasons.length === 1 && i.reasons[0] === "BUDGET")
    .map((i) => i.line_total + existing);
  const estimated_total = Math.min(...totals);
  const budget_conflict =
    !options.length && c.budget && totals.length
      ? {
          quantity: f.quantity ?? 1,
          estimated_total,
          budget: c.budget,
          message:
            "The lowest eligible total is ₹" +
            estimated_total +
            ". Reduce the quantity or explicitly authorize a higher budget in Preferences?",
        }
      : undefined;
  return {
    budget_conflict,
    count: options.length,
    dishes,
    restaurants: [
      ...new Map(
        (menu ? rows.map((i) => i.r) : dishes.map((i) => i.restaurant)).map(
          (r) => [r.id, r],
        ),
      ).values(),
    ],
  };
}
export async function search(
  tx: Tx,
  x: Context,
  f: z.infer<typeof filters>,
  menu = false,
) {
  const rows = await catalogue(tx, [], f.city ?? x.p.city, f.restaurant_id);
  if (f.restaurant_id)
    check(rows.length, "RESTAURANT", "Unknown restaurant.", 404);
  return select(
    rows,
    x.p,
    x.limits,
    f,
    menu,
    menu ? 0 : (await snapshot(tx, x)).total,
  );
}
export async function edit(tx: Tx, x: Context, action: string, body: unknown) {
  if (action === "clear_cart") {
    x.lines = [];
    x.limits = {};
    return save(tx, x);
  }
  if (action === "add_to_cart") {
    const a = inputs.add_to_cart.parse(body);
    x.limits = combine(x.limits, a.constraints ?? {});
    const found = x.lines.find(
      (l) => l.dish_id === a.dish_id && !l.participant,
    );
    if (found) found.quantity += a.quantity ?? 1;
    else x.lines.push({ dish_id: a.dish_id, quantity: a.quantity ?? 1 });
    check(
      x.lines.length <= 50 && (!found || found.quantity <= 50),
      "QUANTITY",
      "Limit 50 per dish and 50 lines.",
    );
  } else {
    const a =
      action === "update_cart_item"
        ? inputs.update_cart_item.parse(body)
        : inputs.remove_from_cart.parse(body);
    const item = x.lines.find(
      (l) =>
        l.dish_id === a.dish_id &&
        (l.participant ?? "") === (a.participant ?? ""),
    );
    check(item, "ITEM", "No matching cart line.", 404);
    if (action === "update_cart_item") {
      const a = inputs.update_cart_item.parse(body);
      x.limits = combine(x.limits, a.constraints ?? {});
      if (a.replace_with) {
        check(
          !x.lines.some(
            (l) =>
              l.dish_id === a.replace_with &&
              l.participant === item.participant,
          ),
          "DUPLICATE",
          "This dish is already in your cart.",
        );
        item.dish_id = a.replace_with;
      }
      item.quantity = a.quantity;
    } else x.lines = x.lines.filter((l) => l !== item);
  }
  try {
    return await save(tx, x, action === "remove_from_cart");
  } catch (e) {
    if (e instanceof Error && "details" in e) {
      const stored = await tx
        .select()
        .from(s.items)
        .where(eq(s.items.uid, x.uid));
      const original = { ...x, lines: stored };
      const current = await snapshot(tx, original);
      const alternatives = await search(tx, original, {
        restaurant_id: current.items[0]?.restaurant_id,
        limit: 3,
        sort: "price",
      });
      e.details = {
        ...(e.details as object),
        alternatives: alternatives.dishes.map((d) => ({
          dish_id: d.id,
          name: d.name,
          price: d.price,
        })),
      };
    }
    throw e;
  }
}
async function checkout(
  tx: Tx,
  x: Context,
  action: string,
  body: unknown,
  channel: string,
) {
  const cart = await snapshot(tx, x);
  check(cart.items.length, "EMPTY", "Your cart is empty.", 409);
  validate(cart);
  const high_value = cart.total > 2000;
  const uid = x.uid;
  if (action === "preview_order") {
    const expires = new Date(Date.now() + 300000);
    await tx
      .update(s.confirmations)
      .set({ consumed: true })
      .where(
        and(
          eq(s.confirmations.uid, uid),
          eq(s.confirmations.channel, channel),
          eq(s.confirmations.consumed, false),
        ),
      );
    const [pending] = await tx
      .insert(s.confirmations)
      .values({ uid, snapshot: cart, profileVersion: x.pv, expires, channel })
      .returning();
    const warnings = [
      "Based on catalogue labels only. Cross-contact is unknown.",
    ];
    if (high_value)
      warnings.push("Above ₹2,000. Confirm the high value separately.");
    if (cart.constraints.budget)
      warnings.push(
        "₹" + (cart.constraints.budget - cart.total) + " left in budget.",
      );
    return {
      cart,
      high_value,
      confirmation_id: pending.id,
      expires_at: expires.toISOString(),
      warnings,
    };
  }
  const a = inputs.place_order.parse(body);
  const where = and(
    eq(s.confirmations.uid, uid),
    eq(s.confirmations.id, a.confirmation_id),
    eq(s.confirmations.channel, channel),
    eq(s.confirmations.consumed, false),
    gt(s.confirmations.expires, new Date()),
  );
  const [ticket] = await tx
    .select()
    .from(s.confirmations)
    .where(where)
    .for("update");
  check(
    ticket &&
      ticket.profileVersion === x.pv &&
      isDeepStrictEqual(ticket.snapshot, cart),
    "CONFIRMATION",
    "Invalid, expired or stale preview. Review your cart again.",
    409,
  );
  if (high_value && channel === "web" && !ticket.ack) {
    await tx.update(s.confirmations).set({ ack: true }).where(where);
    return { needs_ack: true };
  }
  check(
    !high_value || a.acknowledge_high_value,
    "HIGH_VALUE",
    "A second acknowledgement above ₹2,000 is required.",
    409,
  );
  await tx.update(s.confirmations).set({ consumed: true }).where(where);
  const [order] = await tx
    .insert(s.orders)
    .values({ uid, confirmation: ticket.id, snapshot: cart, status: "PLACED" })
    .returning();
  await tx
    .insert(s.orderItems)
    .values(
      cart.items.map((i) => ({
        uid,
        oid: order.id,
        dish: dishData(i),
        quantity: i.quantity,
      })),
    );
  await tx
    .insert(s.history)
    .values({ uid, oid: order.id, status: "PLACED", at: order.created });
  x.lines = [];
  x.limits = {};
  await save(tx, x);
  return reconcile(tx, uid, order);
}
function dishData(i: Option): Dish {
  const {
    id,
    name,
    price,
    restaurant_id,
    prep_minutes,
    veg_type,
    jain_friendly,
    spice_level,
    rating,
    allergens,
  } = i;
  return {
    id,
    name,
    price,
    restaurant_id,
    prep_minutes,
    veg_type,
    jain_friendly,
    spice_level,
    rating,
    allergens,
  };
}
async function reconcile(
  tx: Tx,
  uid: string,
  o: typeof s.orders.$inferSelect,
  cancel = false,
) {
  const oid = o.id;
  const now = Date.now();
  const desired = stage((now - o.created.getTime()) / 1000);
  const steps = [0, 15, 45, 120, 240];
  let status = o.status;
  if (
    status !== "CANCELLED" &&
    statuses.indexOf(desired) > statuses.indexOf(status)
  ) {
    for (
      let k = statuses.indexOf(status) + 1;
      k <= statuses.indexOf(desired);
      k++
    ) {
      await tx
        .insert(s.history)
        .values({
          uid,
          oid,
          status: statuses[k],
          at: new Date(o.created.getTime() + steps[k] * 1000),
        })
        .onConflictDoNothing();
    }
    status = desired;
  }
  if (cancel) {
    check(
      ["PLACED", "ACCEPTED"].includes(status),
      "TOO_LATE",
      "Only placed or accepted orders can be cancelled.",
      409,
    );
    status = "CANCELLED";
    await tx.insert(s.history).values({ uid, oid, status });
  }
  if (status !== o.status)
    await tx
      .update(s.orders)
      .set({ status })
      .where(and(eq(s.orders.uid, uid), eq(s.orders.id, oid)));
  const timeline = await tx
    .select()
    .from(s.history)
    .where(and(eq(s.history.uid, uid), eq(s.history.oid, oid)))
    .orderBy(asc(s.history.at));
  return {
    order_id: oid,
    cart: o.snapshot,
    created: o.created.toISOString(),
    status,
    timeline: timeline.map((t) => ({
      status: t.status,
      at: t.at.toISOString(),
    })),
  };
}
function top(names: string[]) {
  const counts = new Map<string, number>();
  names.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1));
  return Array.from(counts, ([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5);
}
async function remember(tx: Tx, x: Context) {
  const [m] = await tx.select().from(s.memory).where(eq(s.memory.uid, x.uid));
  const past = m.enabled
    ? await tx
        .select({ cart: s.orders.snapshot })
        .from(s.orders)
        .where(
          and(
            eq(s.orders.uid, x.uid),
            ne(s.orders.status, "CANCELLED"),
            gt(s.orders.created, m.since),
          ),
        )
        .orderBy(desc(s.orders.created))
        .limit(100)
    : [];
  const food = past.flatMap((o) => o.cart.items);
  const fav = top(food.map((i) => i.id));
  const fresh = await catalogue(
    tx,
    fav.map((f) => f.name),
  );
  const constraints = combine(x.p, x.limits);
  const usual = fav
    .flatMap((f) =>
      fresh
        .filter((a) => a.d.id === f.name)
        .map((a) => choice(a.d, a.r, x.p, constraints)),
    )
    .filter((i) => i.eligible);
  return {
    city: x.p.city,
    constraints,
    enabled: m.enabled,
    restaurants: top(past.map((o) => o.cart.items[0].restaurant.name)),
    dishes: top(food.map((i) => i.name)),
    cuisines: top(food.map((i) => i.restaurant.cuisine)),
    spice: top(food.map((i) => String(i.spice_level))),
    average: past.length
      ? Math.round(past.reduce((n, o) => n + o.cart.total, 0) / past.length)
      : null,
    usual,
  };
}
export async function commerce(
  uid: string,
  action: Action,
  raw: unknown,
  channel = "external",
) {
  const a = inputs[action].parse(raw);
  return db.transaction(async (tx) => {
    const x = await locked(tx, uid);
    const run = async () => {
      switch (action) {
        case "get_menu":
        case "search_restaurants":
          return search(tx, x, filters.parse(a), action === "get_menu");
        case "view_cart":
          return snapshot(tx, x);
        case "preview_order":
        case "place_order":
          return checkout(tx, x, action, a, channel);
        case "get_user_preferences":
          return remember(tx, x);
        case "get_order_history": {
          const rows = await tx
            .select()
            .from(s.orders)
            .where(eq(s.orders.uid, uid))
            .orderBy(desc(s.orders.created))
            .limit(25);
          return {
            orders: await Promise.all(rows.map((o) => reconcile(tx, uid, o))),
          };
        }
        case "cancel_order":
        case "track_order": {
          const { order_id } = inputs.track_order.parse(a);
          const [o] = await tx
            .select()
            .from(s.orders)
            .where(and(eq(s.orders.uid, uid), eq(s.orders.id, order_id)))
            .for("update");
          check(o, "ORDER", "Order not found.", 404);
          return reconcile(tx, uid, o, action === "cancel_order");
        }
        default:
          return edit(tx, x, action, a);
      }
    };
    const result = await run();
    if ("needs_ack" in result) return result;
    return outputs[action].parse(result);
  });
}
