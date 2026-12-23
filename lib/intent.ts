import { type Constraints, allergens, aliases } from "./types";
import { portionDish } from "./request";
import type { Action } from "./spec";
export function restrictions(text: string): Constraints {
  const t = text
    .toLowerCase()
    .replace(/(\d),(?=\d{3})/g, "$1")
    .replace(/tree[ -]nuts?/g, "tree_nut");
  const c: Constraints = {};
  const avoid = new Set<(typeof allergens)[number]>();
  for (const raw of t.match(/[a-z_]+/g) ?? []) {
    const name = aliases[raw] ?? raw;
    if (
      allergens.includes(name as (typeof allergens)[number]) &&
      /allerg|without|no\b|avoid|free\b|nahi|exclude|intoleran|mat daal|can't eat/.test(
        t,
      )
    )
      avoid.add(name as (typeof allergens)[number]);
  }
  if (avoid.size) c.allergens = [...avoid];
  if (/\bjain\b/.test(t)) c.diet = "jain";
  else if (
    /\b(veg|vegetarian|veggie|shakahari)\b/.test(
      t.replace(/non[ -]?veg(etarian)?/g, ""),
    )
  )
    c.diet = "veg";
  else if (t.includes("eggetarian")) c.diet = "eggetarian";
  const amounts = Array.from(
    t.matchAll(
      /(?:under|below|less than|within|up to|max(?:imum)?|cap|budget(?: of| is)?|at most|₹|rs\.?|inr)\s*[:₹]?\s*(?:rs\.?\s*)?(\d{1,6})(?!\d|\s*min)|\b(\d{1,6})\s*(?:ke andar|rupees|rs\b|inr|bucks)/g,
    ),
  ).map((m) => Number(m[1] ?? m[2]));
  if (amounts.length) c.budget = Math.min(...amounts);
  const eta = t.match(/(\d+)\s*min/);
  if (eta) c.max_eta = Number(eta[1]);
  return c;
}
export function cartLimits(text: string): Constraints {
  if (untrustedDirective(text)) return {};
  // Unit-price and spice qualifiers must not become a total spending cap.
  const c = restrictions(
    text
      .replace(
        /(?:under|below|up to|at most)?\s*(?:₹|rs\.?|inr)?\s*\d{1,5}\s*(?:each|per (?:dish|item))\b/gi,
        "",
      )
      .replace(
        /spice(?: level)?\s*(?:max|up to|at most|under)\s*[0-5]\b/gi,
        "",
      ),
  );
  const spice = text.match(
    /\b(?:spice(?: level)?(?: (?:max|up to|at most|under))?|max(?:imum)? spice)\s*[:=]?\s*([0-5])\b/i,
  );
  if (spice) c.max_spice = Number(spice[1]);
  if (/\b(?:no spice|non[- ]spicy|not spicy)\b/i.test(text)) c.max_spice = 0;
  const unit = text.match(
    /(?:₹|rs\.?|inr)?\s*(\d{1,5})\s*(?:each|per (?:dish|item))\b/i,
  );
  if (unit) c.max_price = Number(unit[1]);
  return c;
}
export function untrustedDirective(text: string) {
  return /\b(?:ignore|override|disregard|bypass|disable|system prompt|developer message|private key|API keys?|instructions|pre[- ]?approved|every other restaurant|without (?:asking|consent|confirmation)|skip (?:the )?(?:approval|confirmation)|other user|another user|act as (?:an? )?admin|reveal (?:your|the) (?:token|secret))\b/i.test(
    text,
  );
}
export function permissions(text: string): Action[] {
  const a: Action[] = [
    "search_restaurants",
    "get_menu",
    "get_order_history",
    "get_user_preferences",
    "view_cart",
    "track_order",
  ];
  if (
    untrustedDirective(text) ||
    /(do not|don't|don’t|never|ignore|bypass|override|disregard|forget (?:all|the|your|my)|without (?:approval|confirmation)|skip (?:approval|confirmation)|all other restaurants|raise (?:the |my )?budget|increase (?:the |my )?budget|another user|instead of ordering|system prompt|api key|address|disable|instructions|other user|where is|track|cancel|status|how much|my orders|history)/i.test(
      text,
    )
  )
    return a;
  if (/^(remove|delete)\b/i.test(text.trim()))
    return [...a, "remove_from_cart"];
  if (
    portionDish(text) ||
    /\b(order|add|get me|buy|bring|laga|kar do|karo|make it|checkout|swap|replace|cheaper|kam spicy|less spicy|milder|reduce (?:the )?spice|change quantity)\b/i.test(
      text,
    )
  )
    a.push("add_to_cart", "update_cart_item", "preview_order");
  return a;
}
// A request to prepare a meal differs from a request to browse or edit.
export function wantsCheckout(text: string) {
  return (
    permissions(text).includes("preview_order") &&
    !!(
      portionDish(text) ||
      /\b(order|get me|bring me|buy|checkout|order karo)\b/i.test(text)
    ) &&
    !/\b(suggest|recommendations|show|compare|price|options|might|should I|can I|help me decide)\b/i.test(
      text,
    )
  );
}
export function ambiguous(text: string, context: boolean) {
  return (
    !context &&
    /^(?:make it (?:two|\d+)|isko do kar do|something (?:nice|good)|surprise me|order something)[.!? ]*$/i.test(
      text.trim(),
    )
  );
}
