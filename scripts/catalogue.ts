import "./env";
import { writeFileSync, mkdirSync } from "node:fs";
import assert from "node:assert/strict";
import { connect } from "../lib/client";
import { matches } from "../lib/spec";
import { cities, dish, rest, diets, allergens } from "../lib/types";
import restaurants from "../data/twiggy_genie_v1/restaurants.json";
import dishes from "../data/twiggy_genie_v1/dishes.json";

const base = process.env.APP_URL ?? "http://localhost:3000";
async function main() {
  const ids = new Set<string>();
  let open = 0,
    menuCount = 0,
    blocked = 0,
    eligible = 0;
  for (const [index, city] of cities.entries()) {
    const diet = diets[index % diets.length];
    const prohibited = [
      allergens[index],
      allergens[(index + 1) % allergens.length],
    ];
    const budget = 300;
    const auth = await fetch(base + "/api/eval/token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ city, diet, allergens: prohibited, budget }),
    });
    assert.equal(auth.status, 200);
    const client = await connect(base, (await auth.json()).token);
    try {
      for (const raw of restaurants.filter((r) => r.city === city)) {
        const restaurant = rest.parse(raw);
        const result = await client.callTool({
          name: "get_menu",
          arguments: { restaurant_id: restaurant.id },
        });
        assert(!result.isError);
        const payload = JSON.stringify(result);
        assert(
          !payload.includes('"description":') &&
            !payload.includes(restaurant.description),
        );
        const menu = matches.parse(result.structuredContent);
        assert.equal(menu.dishes.length, 25);
        assert.equal(menu.restaurants.length, 1);
        const expectedRestaurant = rest
          .omit({ description: true })
          .strip()
          .parse(raw);
        assert.deepEqual(menu.restaurants[0], expectedRestaurant);
        if (restaurant.is_open) open++;
        menuCount++;
        for (const option of menu.dishes) {
          assert(!ids.has(option.id));
          ids.add(option.id);
          const source = dish.parse(dishes.find((d) => d.id === option.id));
          assert.deepEqual(dish.strip().parse(option), source);
          assert.equal(source.restaurant_id, restaurant.id);
          assert.deepEqual(option.restaurant, expectedRestaurant);
          assert(option.eta_minutes >= source.prep_minutes);
          const permitted =
            diet === "veg"
              ? source.veg_type === "veg"
              : diet === "eggetarian"
                ? source.veg_type !== "nonveg"
                : diet === "jain"
                  ? source.veg_type === "veg" && source.jain_friendly
                  : true;
          const allowed =
            permitted &&
            restaurant.is_open &&
            source.price <= budget &&
            !source.allergens.some((a) => prohibited.includes(a));
          assert.equal(option.eligible, allowed, source.id);
          if (allowed) eligible++;
          else blocked++;
        }
      }
    } finally {
      await client.close();
    }
  }
  assert.equal(menuCount, 120);
  assert.equal(open, 111);
  assert.equal(ids.size, 3000);
  const result = {
    at: new Date().toISOString(),
    scope: new URL(base).hostname,
    menuCount,
    open,
    dishes: ids.size,
    eligible,
    blocked,
    descriptionsLeaked: 0,
  };
  mkdirSync("reports", { recursive: true });
  writeFileSync(
    "reports/catalogue-check.json",
    JSON.stringify(result, null, 2),
  );
  console.log(result);
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
