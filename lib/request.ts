import { normal, check, type Option } from "./policy";
import type { Cart } from "./policy";
export function explicitQuantity(message: string) {
  const t = message.toLowerCase();
  const m = t.match(
    /\b(?:order|buy|add|bring|make it|get me|for|quantity)\s+(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\b(?!\s*(?:min|rupees|rs\b))/,
  );
  if (!m) return /\bisko do kar do\b/.test(t) ? 2 : undefined;
  return /^\d+$/.test(m[1])
    ? Number(m[1])
    : "zero one two three four five six seven eight nine ten"
        .split(" ")
        .indexOf(m[1]);
}
// A terse menu request can specify portions without using an order verb.
// Exclude questions, browsing prompts and generic meal descriptions.
export function portionDish(message: string) {
  const text = message.trim().toLowerCase();
  if (
    /\b(show|suggest|find|recommend|compare|how|what|which|can|could|would|do|not|no|don't|please show|something|food|meal|lunch|dinner|breakfast|ideas|options|order|add|remove|delete|ignore|instead|price|cost|under|budget|allergy|allergic|never|without|help)\b/.test(
      text,
    )
  )
    return;
  const phrase = text.match(
    /^([a-z][a-z' -]{1,60}?)\s+for\s+(?:[1-9]\d?|one|two|three|four|five|six|seven|eight|nine|ten)(?:\s+please)?[.!]*$/,
  )?.[1];
  return phrase && explicitQuantity(text) ? normal(phrase) : undefined;
}
export function namedKitchen(message: string) {
  return message.match(/\bfrom\s+([a-z][a-z '-]*?\s+\d{1,3})\b/i)?.[1];
}
export function enforceSelection(
  message: string,
  args: Record<string, unknown>,
  options: Option[],
  cart: Pick<Cart, "items">,
  action = "add_to_cart",
) {
  const id = args.replace_with ?? args.dish_id;
  const option =
    options.find((o) => o.id === id) ?? cart.items.find((i) => i.id === id);
  check(
    option,
    "SELECTION",
    "Look up the dish and confirm its eligibility first.",
  );
  const current = cart.items.find(
    (i) =>
      i.id === args.dish_id &&
      (i.participant ?? "") === (args.participant ?? ""),
  );
  const cheaper = /\b(cheaper|less expensive|lower price|sasta)\b/i.test(
    message,
  );
  const milder =
    /\b(less spicy|milder|kam spicy|reduce (?:the )?spice)\b/i.test(message);
  const adjust = /\b(make it|isko do kar do|change quantity)\b/i.test(message);
  if (cart.items.length && (cheaper || milder || adjust)) {
    check(
      action === "update_cart_item" && current,
      "SELECTION",
      "Edit an existing line rather than adding another dish.",
    );
    if (cheaper || milder) {
      check(
        (!cheaper || option.price < current.price) &&
          (!milder || option.spice_level < current.spice_level),
        "SELECTION",
        "Choose a replacement that meets the requested change.",
      );
      args.quantity = current.quantity;
    } else
      check(
        !args.replace_with,
        "SELECTION",
        "Change the quantity without replacing the dish.",
      );
  }
  const dish = portionDish(message);
  check(
    !dish || (" " + normal(option.name) + " ").includes(" " + dish + " "),
    "SELECTION",
    "Ask before making a substitution for the requested dish.",
  );
  const named = namedKitchen(message);
  check(
    !named || normal(named) === normal(option.restaurant.name),
    "KITCHEN",
    "That restaurant name does not match. Please clarify.",
  );
  const requested = explicitQuantity(message);
  if (requested !== undefined) {
    check(
      requested > 0 && requested <= 50,
      "QUANTITY",
      "Please choose between 1 and 50 portions.",
    );
    args.quantity = requested;
  }
}
