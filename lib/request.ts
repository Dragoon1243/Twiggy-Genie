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
export function namedKitchen(message: string) {
  return message.match(/\bfrom\s+([a-z][a-z '-]*?\s+\d{1,3})\b/i)?.[1];
}
export function enforceSelection(
  message: string,
  args: Record<string, unknown>,
  options: Option[],
  cart: Cart,
) {
  const id = args.replace_with ?? args.dish_id;
  const option =
    options.find((o) => o.id === id) ?? cart.items.find((i) => i.id === id);
  check(
    option,
    "SELECTION",
    "Look up the dish and confirm its eligibility first.",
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
