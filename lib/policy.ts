import { z } from "zod";
import {
  constraints,
  dish,
  rest,
  profile,
  statuses,
  type Constraints,
  type Profile,
  type Dish,
  type Restaurant,
} from "./types";
export class Fault extends Error {
  constructor(
    public code: string,
    message: string,
    public status = 400,
    public details?: Record<string, unknown>,
  ) {
    super(message);
  }
}
export function check(
  ok: unknown,
  code: string,
  message: string,
  status = 400,
  details?: Record<string, unknown>,
): asserts ok {
  if (!ok) throw new Fault(code, message, status, details);
}
const ranking = ["jain", "veg", "eggetarian", "nonveg"] as const;
export function combine(...layers: Constraints[]): Constraints {
  const c: Constraints = {
    allergens: [...new Set(layers.flatMap((l) => l.allergens ?? []))],
  };
  for (const l of layers) {
    if (
      l.diet &&
      (!c.diet || ranking.indexOf(l.diet) < ranking.indexOf(c.diet))
    )
      c.diet = l.diet;
    for (const k of ["budget", "max_eta", "max_price", "max_spice"] as const)
      if (l[k] !== undefined) c[k] = Math.min(c[k] ?? Infinity, l[k]);
  }
  return c;
}
export function distance(lat: number, lng: number, r: Restaurant) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat - r.lat) * rad) / 2) ** 2 +
    Math.cos(lat * rad) *
      Math.cos(r.lat * rad) *
      Math.sin(((lng - r.lng) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, a)));
}
function positive(v: string | undefined, fallback: number) {
  return v && Number.isFinite(+v) && +v > 0 ? +v : fallback;
}
export function eta(d: Dish, r: Restaurant, p: Profile) {
  return (
    d.prep_minutes +
    Math.ceil(
      (60 *
        distance(p.lat, p.lng, r) *
        positive(process.env.ROUTE_FACTOR, 1.3)) /
        positive(process.env.TRAVEL_KMH, 24),
    )
  );
}
export function issues(
  d: Dish,
  r: Restaurant,
  p: Profile,
  c: Constraints,
  total: number,
) {
  const problems: string[] = [];
  if (r.city !== p.city) problems.push("CITY");
  if (!r.is_open) problems.push("CLOSED");
  if (
    (c.diet === "jain" && (!d.jain_friendly || d.veg_type !== "veg")) ||
    (c.diet === "veg" && d.veg_type !== "veg") ||
    (c.diet === "eggetarian" && d.veg_type === "nonveg")
  )
    problems.push("DIET");
  if (d.allergens.some((a) => c.allergens?.includes(a)))
    problems.push("ALLERGEN");
  if (c.max_spice !== undefined && d.spice_level > c.max_spice)
    problems.push("SPICE");
  if (c.max_price !== undefined && d.price > c.max_price)
    problems.push("PRICE");
  if (c.budget && total > c.budget) problems.push("BUDGET");
  if (c.max_eta && eta(d, r, p) > c.max_eta) problems.push("ETA");
  return problems;
}
export const option = dish.extend({
  restaurant: rest.omit({ description: true }),
  eligible: z.boolean(),
  reasons: z.array(z.string()),
  eta_minutes: z.number(),
  quantity: z.number(),
  line_total: z.number(),
  participant: z.string().optional(),
});
export type Option = z.infer<typeof option>;
export function choice(
  d: Dish,
  r: Restaurant,
  p: Profile,
  c: Constraints,
  quantity = 1,
  existing = 0,
): Option {
  const line_total = d.price * quantity,
    reasons = issues(d, r, p, c, existing + line_total);
  return {
    ...d,
    restaurant: r,
    quantity,
    line_total,
    eta_minutes: eta(d, r, p),
    eligible: !reasons.length,
    reasons,
  };
}
export const cartSchema = z.object({
  version: z.number(),
  items: z.array(option),
  subtotal: z.number(),
  total: z.number(),
  delivery_fee: z.number(),
  eta_minutes: z.number(),
  constraints,
  safe: z.boolean(),
  checks: z.array(z.string()),
  destination: z
    .object(profile.shape)
    .pick({ city: true, address: true, lat: true, lng: true }),
});
export type Cart = z.infer<typeof cartSchema>;
export const ticket = z.object({
  cart: cartSchema,
  confirmation_id: z.string(),
  expires_at: z.string(),
  high_value: z.boolean(),
  warnings: z.array(z.string()),
});
export type Ticket = z.infer<typeof ticket>;
export const receipt = z.object({
  order_id: z.string(),
  cart: cartSchema,
  status: z.enum(statuses),
  created: z.string(),
  timeline: z.array(z.object({ status: z.enum(statuses), at: z.string() })),
});
export type Receipt = z.infer<typeof receipt>;
export function validate(cart: Cart) {
  const code = cart.checks[0];
  if (!code) return;
  const reason: Record<string, string> = {
    CLOSED: "This kitchen is closed.",
    CITY: "Choose a kitchen in your delivery city.",
    DIET: "This dish conflicts with your diet.",
    ALLERGEN: "A listed allergen conflicts with your restrictions.",
    BUDGET:
      "₹" +
      cart.total +
      " exceeds the ₹" +
      cart.constraints.budget +
      " cap. Reduce the quantity or explicitly change the cap in Preferences.",
    ETA: "Estimated arrival exceeds your limit.",
    PRICE: "A dish exceeds your per-item price limit.",
    SPICE: "A dish exceeds your spice limit.",
    RESTAURANT: "Your cart is for one kitchen. Clear it before switching.",
  };
  throw new Fault(code, reason[code] ?? "Review your cart.", 409, {
    total: cart.total,
    limit: cart.constraints.budget,
  });
}
export function normal(s: string) {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\bbiriyanis?\b|\bbiryanis\b/g, "biryani")
    .replace(/\bveggie\b/g, "veg")
    .replace(/\bdesert\b/g, "dessert")
    .replace(/\bchili\b/g, "chilli");
}
export function match(haystack: string, needle: string) {
  if (!normal(needle)) return false;
  const words = normal(haystack).split(" ");
  return normal(needle)
    .split(" ")
    .every((q) =>
      words.some((w) => {
        if (/\d/.test(q)) return w === q;
        if (w.includes(q)) return true;
        if (q.length < 5 || Math.abs(w.length - q.length) > 1) return false;
        let i = 0;
        while (i < q.length && q[i] === w[i]) i++;
        return (
          q.slice(i + Number(q.length >= w.length)) ===
          w.slice(i + Number(w.length >= q.length))
        );
      }),
    );
}
export function stage(seconds: number) {
  return seconds >= 240
    ? "DELIVERED"
    : seconds >= 120
      ? "OUT_FOR_DELIVERY"
      : seconds >= 45
        ? "PREPARING"
        : seconds >= 15
          ? "ACCEPTED"
          : "PLACED";
}
