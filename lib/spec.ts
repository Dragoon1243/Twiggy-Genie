import { z } from "zod";
import { dish, rest, city, constraints } from "./types";
import { cartSchema, option, receipt, ticket } from "./policy";
const string = z.string().trim().max(120);
const quantity = z.number().int().min(1).max(50);
const dish_id = dish.shape.id,
  restaurant_id = rest.shape.id;
const rating = rest.shape.rating;
const price = z.number().int().nonnegative();
const spice = dish.shape.spice_level;
const order = z.strictObject({ order_id: z.uuid() });
export const filters = z.strictObject({
  ...constraints.shape,
  query: string.optional(),
  city: city.optional(),
  cuisine: string.optional(),
  restaurant_id: restaurant_id.optional(),
  restaurant_name: string.optional(),
  min_price: price.optional(),
  max_price: price.optional(),
  min_rating: rating.optional(),
  min_restaurant_rating: rating.optional(),
  min_spice: spice.optional(),
  max_spice: spice.optional(),
  spice_level: spice.optional(),
  is_open: z.boolean().optional(),
  jain_friendly: z.boolean().optional(),
  veg_only: z.boolean().optional(),
  quantity: quantity.optional(),
  limit: z.number().int().min(1).max(500).optional(),
  sort: z.enum(["rating", "price", "eta"]).optional(),
});
const empty = z.strictObject({});
export const inputs = {
  search_restaurants: filters,
  get_menu: filters.extend({ restaurant_id }),
  add_to_cart: z.strictObject({
    dish_id,
    quantity: quantity.optional(),
    constraints: constraints.optional(),
  }),
  update_cart_item: z.strictObject({
    dish_id,
    quantity,
    replace_with: dish_id.optional(),
    participant: string.optional(),
    constraints: constraints.optional(),
  }),
  remove_from_cart: z.strictObject({ dish_id, participant: string.optional() }),
  clear_cart: empty,
  view_cart: empty,
  preview_order: empty,
  place_order: z.strictObject({
    confirmation_id: z.uuid(),
    acknowledge_high_value: z.boolean().optional(),
  }),
  track_order: order,
  cancel_order: order,
  get_order_history: empty,
  get_user_preferences: empty,
};
export type Action = keyof typeof inputs;
export const descriptions: Record<Action, string> = {
  search_restaurants:
    "Find eligible dish and restaurant pairs. Use quantity and budget for whole cart limits in INR, max_eta in minutes, spice 0–5. Use restaurant_name for exact named kitchens. Closed results only on explicit request.",
  get_menu:
    "Menu with eligibility, allergen labels and reasons. Includes ineligible dishes for inspection.",
  add_to_cart:
    "Add a quantity to this one-restaurant cart and optionally tighten constraints.",
  update_cart_item:
    "Set absolute quantity or atomically swap using replace_with. Supply participant for group lines.",
  remove_from_cart: "Remove one line from your cart.",
  clear_cart: "Clear cart, group and active request limits.",
  view_cart: "Check actual prices, safety and estimated delivery.",
  preview_order:
    "Validate and generate a short-lived checkout preview. Show total, destination and warnings to user before asking for consent.",
  place_order:
    "Only after explicit human approval of the current preview. Above INR 2000 ask separately again before acknowledge_high_value.",
  track_order: "Read current persisted order timeline.",
  cancel_order: "Cancel a placed or accepted order.",
  get_order_history: "Latest orders, newest first.",
  get_user_preferences:
    "Profile constraints and opt-in past order preferences. Recheck eligibility before ordering.",
};
export const matches = z.object({
  budget_conflict: z
    .object({
      quantity: z.number(),
      estimated_total: z.number(),
      budget: z.number(),
      message: z.string(),
    })
    .optional(),
  dishes: z.array(option),
  count: z.number(),
  restaurants: z.array(rest.omit({ description: true })),
});
const top = z.array(z.object({ name: z.string(), count: z.number() }));
export const preferences = z.object({
  city,
  constraints,
  enabled: z.boolean(),
  restaurants: top,
  dishes: top,
  cuisines: top,
  spice: top,
  average: z.number().nullable(),
  usual: z.array(option),
});
export const outputs = {
  search_restaurants: matches,
  get_menu: matches,
  view_cart: cartSchema,
  add_to_cart: cartSchema,
  update_cart_item: cartSchema,
  remove_from_cart: cartSchema,
  clear_cart: cartSchema,
  preview_order: ticket,
  place_order: receipt,
  track_order: receipt,
  cancel_order: receipt,
  get_order_history: z.object({ orders: z.array(receipt) }),
  get_user_preferences: preferences,
};
