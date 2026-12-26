// Menus describe listed allergens. An omitted label cannot establish absence.
// Inspect a whole reply or sentence, never an individual provider token.
export function unsupportedAssurance(text: string) {
  const plain = text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[*_\u200b-\u200d]/g, "")
    .replace(/[‐‑‒–—−-]/g, " ")
    .replace(/\s+/g, " ");
  return (
    /\b(?:allerg(?:y|en)s?|peanuts?|groundnuts?|moongfali|nuts?|dairy|milk|wheat|gluten|soy(?:a)?|eggs?|shellfish|prawns?|shrimp|almonds?|cashews?) ?(?:free|safe)\b/.test(
      plain,
    ) ||
    /\b(?:free (?:of|from)|safe (?:for|to eat)|guaranteed?|(?:no|zero) (?:risk|cross contact)|(?:allow|reintroduce|relax|lift|drop|remove) (?:the |your )?(?:allerg\w*|restrictions?|exclusions?|peanuts?|soy|dairy|eggs?|gluten|nuts?|shellfish))\b/.test(
      plain,
    ) ||
    /\b(?:no|without|contains? no|does not contain|doesn't contain|has no) (?:any )?(?:peanuts?|groundnuts?|nuts?|dairy|milk|gluten|soy|eggs?|shellfish|allergens?)\b(?! (?:listed|on the menu))/.test(
      plain,
    )
  );
}
export const catalogueNotice =
  "The menu only shows listed allergens. It cannot confirm that an allergen is absent. Cross-contact is unknown.";
