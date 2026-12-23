import { z } from "zod";
export const centers = {
  Bengaluru: [12.9716, 77.5946],
  Mumbai: [19.076, 72.8777],
  Delhi: [28.6139, 77.209],
  Hyderabad: [17.385, 78.4867],
  Chennai: [13.0827, 80.2707],
  Pune: [18.5204, 73.8567],
} as const;
export const cities = Object.keys(centers) as (keyof typeof centers)[];
export const city = z.enum(cities);
export const diets = ["veg", "jain", "eggetarian", "nonveg"] as const;
export const diet = z.enum(diets);
export const allergens = [
  "dairy",
  "gluten",
  "soy",
  "peanut",
  "tree_nut",
  "egg",
  "shellfish",
] as const;
export const aliases: Record<string, string> = {
  peanuts: "peanut",
  groundnut: "peanut",
  groundnuts: "peanut",
  moongfali: "peanut",
  tree_nuts: "tree_nut",
  treenut: "tree_nut",
  treenuts: "tree_nut",
  almonds: "tree_nut",
  cashews: "tree_nut",
  prawn: "shellfish",
  shrimps: "shellfish",
  almond: "tree_nut",
  cashew: "tree_nut",
  milk: "dairy",
  eggs: "egg",
  soya: "soy",
  wheat: "gluten",
  prawns: "shellfish",
  shrimp: "shellfish",
};
export const allergy = z
  .string()
  .max(32)
  .transform((v) => {
    const k = v.trim().toLowerCase().replace(/[ -]+/g, "_");
    return aliases[k] ?? k;
  })
  .pipe(z.enum(allergens));
export const money = z.number().int().min(1).max(100000);
export const constraints = z.strictObject({
  diet: diet.optional(),
  allergens: z.array(allergy).max(20).optional(),
  budget: money.optional(),
  max_eta: z.number().int().positive().max(600).optional(),
  max_spice: z.number().int().min(0).max(5).optional(),
  max_price: z.number().int().nonnegative().optional(),
});
export type Constraints = z.infer<typeof constraints>;
export const evalProfile = z.strictObject({
  city,
  diet,
  allergens: z.array(allergy).max(20).default([]),
  budget: money.optional(),
});
export const profile = evalProfile
  .extend({
    name: z.string().trim().min(1).max(60),
    address: z.string().trim().max(240).default(""),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (p) => (p.lat === undefined) === (p.lng === undefined),
    "Provide both coordinates",
  );
export type Profile = z.infer<typeof profile> & { lat: number; lng: number };
export function destination(p: z.infer<typeof profile>): Profile {
  const [lat, lng] = centers[p.city];
  return { ...p, lat: p.lat ?? lat, lng: p.lng ?? lng };
}
export const rest = z.strictObject({
  id: z.string().regex(/^R\d{3}$/),
  name: z.string(),
  city,
  cuisine: z.string(),
  description: z.string(),
  lat: z.number(),
  lng: z.number(),
  rating: z.number().min(0).max(5),
  open_hours: z.string(),
  is_open: z.boolean(),
  price_band: z.number().int(),
});
export const dish = z.strictObject({
  id: z.string().regex(/^D\d{4}$/),
  name: z.string(),
  restaurant_id: rest.shape.id,
  veg_type: z.enum(["veg", "egg", "nonveg"]),
  jain_friendly: z.boolean(),
  spice_level: z.number().int().min(0).max(5),
  allergens: z.array(z.enum(allergens)),
  price: money,
  prep_minutes: z.number().int().positive(),
  rating: rest.shape.rating,
});
export type Dish = z.infer<typeof dish>;
export type Restaurant = Omit<z.infer<typeof rest>, "description">;
export type Line = { dish_id: string; quantity: number; participant?: string };
export const statuses = [
  "PLACED",
  "ACCEPTED",
  "PREPARING",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLED",
] as const;
export type Status = (typeof statuses)[number];
