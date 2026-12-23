import "./env";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import { connect } from "../lib/client";
import { inputs, type Action, outputs } from "../lib/spec";
import { z } from "zod";
import rs from "../data/twiggy_genie_v1/restaurants.json";
import ds from "../data/twiggy_genie_v1/dishes.json";
const base = process.env.APP_URL ?? "http://localhost:3000";
const headers = { "Content-Type": "application/json" };
async function token(profile: object) {
  const res = await fetch(base + "/api/eval/token", {
    method: "POST",
    headers,
    body: JSON.stringify(profile),
  });
  assert.equal(res.status, 200, "evaluation token endpoint " + res.status);
  const { token } = await res.json();
  assert.equal(typeof token, "string");
  return token as string;
}
async function main() {
  assert.equal((await fetch(base + "/api/health")).status, 200);
  assert.equal(
    (
      await fetch(base + "/mcp", {
        method: "POST",
        headers: { ...headers, Authorization: "Bearer invalid" },
        body: "{}",
      })
    ).status,
    401,
  );
  const p = { city: "Bengaluru", diet: "nonveg", allergens: [] };
  const a = await token(p),
    b = await token(p);
  assert.notEqual(a, b);
  const client = await connect(base, a),
    other = await connect(base, b);
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map((t) => t.name).sort(), Object.keys(inputs).sort());
  assert(tools.every((t) => t.inputSchema && t.outputSchema));
  // Check what external clients actually discover, including optionality and
  // top-level types, rather than accepting an arbitrary object-shaped schema.
  for (const tool of tools) {
    const action = tool.name as Action;
    assert(tool.description?.trim());
    for (const [kind, wire, source] of [
      ["input", tool.inputSchema, inputs[action]],
      ["output", tool.outputSchema!, outputs[action]],
    ] as const) {
      const expected = z.toJSONSchema(source, {
        io: kind,
        unrepresentable: "any",
      });
      const label = action + " " + kind;
      assert.equal(wire.type, "object", label);
      assert.deepEqual(
        Object.keys(wire.properties ?? {}).sort(),
        Object.keys(source.shape).sort(),
        label + " fields",
      );
      assert.deepEqual(
        [...(wire.required ?? [])].sort(),
        [...(expected.required ?? [])].sort(),
        label + " required",
      );
      for (const [key, field] of Object.entries(expected.properties ?? {})) {
        if (typeof field === "object" && field.type)
          assert.deepEqual(
            (wire.properties?.[key] as { type?: unknown })?.type,
            field.type,
            label + " " + key,
          );
      }
    }
  }
  console.log("Discovered", tools.length, "typed tools");
  async function call<T extends Action>(
    name: T,
    args: Record<string, unknown> = {},
    err?: string,
    c = client,
  ): Promise<z.infer<(typeof outputs)[T]>> {
    const result = await c.callTool({ name, arguments: args });
    if (err) {
      assert(result.isError, name + " did not reject " + err);
      assert(
        JSON.stringify(result.content).includes(err),
        name +
          " expected " +
          err +
          " " +
          JSON.stringify(result.content).slice(0, 200),
      );
      return undefined as never;
    }
    assert(
      !result.isError,
      name + " " + JSON.stringify(result.content).slice(0, 200),
    );
    return outputs[name].parse(result.structuredContent) as z.infer<
      (typeof outputs)[T]
    >;
  }
  const capped = await call("search_restaurants", {
    quantity: 10,
    budget: 400,
  });
  assert.equal(capped.count, 0);
  assert(
    capped.budget_conflict && capped.budget_conflict.estimated_total > 400,
  );
  const list = await call("search_restaurants", { quantity: 2, budget: 500 });
  assert(
    list.count && list.dishes.every((d) => d.price * 2 <= 500 && d.eligible),
  );
  const d = list.dishes[0],
    dish_id = d.id;
  const menu = await call("get_menu", { restaurant_id: d.restaurant_id });
  assert.equal(menu.dishes.length, 25);
  assert(!JSON.stringify(menu).includes("description"));
  const closed = rs.find((r) => !r.is_open)!;
  const blocked = await connect(base, await token({ ...p, city: closed.city }));
  await call(
    "add_to_cart",
    { dish_id: ds.find((d) => d.restaurant_id === closed.id)!.id },
    "CLOSED",
    blocked,
  );
  await blocked.close();
  for (const test of [
    "veg",
    "jain",
    "eggetarian",
    "peanut",
    "shellfish",
    "multiple",
  ]) {
    const allergy = ["peanut", "shellfish", "multiple"].includes(test);
    const food = ds.find(
      (i) =>
        rs.find((r) => r.id === i.restaurant_id)?.is_open &&
        (allergy
          ? i.allergens.includes(test === "multiple" ? "dairy" : test)
          : test === "veg"
            ? i.veg_type === "egg"
            : test === "jain"
              ? i.veg_type === "veg" && !i.jain_friendly
              : i.veg_type === "nonveg"),
    )!;
    const u = await connect(
      base,
      await token({
        city: rs.find((r) => r.id === food.restaurant_id)!.city,
        diet: allergy ? "nonveg" : test,
        allergens: allergy
          ? test === "multiple"
            ? ["milk", "peanuts"]
            : [test]
          : [],
      }),
    );
    await call(
      "add_to_cart",
      { dish_id: food.id },
      allergy ? "ALLERGEN" : "DIET",
      u,
    );
    await u.close();
  }
  const cart = await call("add_to_cart", {
    dish_id,
    quantity: 1,
    constraints: { budget: d.price * 2 },
  });
  assert.equal(cart.total, d.price);
  assert.equal((await call("view_cart", {}, undefined, other)).items.length, 0);
  await call("add_to_cart", { dish_id }, undefined, other);
  const old = await call("preview_order");
  await call("update_cart_item", { dish_id, quantity: 2 });
  await call("add_to_cart", { dish_id }, "BUDGET");
  await call(
    "place_order",
    { confirmation_id: old.confirmation_id },
    "CONFIRMATION",
  );
  const { confirmation_id } = await call("preview_order");
  await call("place_order", { confirmation_id: randomUUID() }, "CONFIRMATION");
  await call("place_order", { confirmation_id }, "CONFIRMATION", other);
  assert.equal((await call("get_order_history")).orders.length, 0);
  const results = await Promise.all(
    [1, 2].map(() =>
      client.callTool({ name: "place_order", arguments: { confirmation_id } }),
    ),
  );
  assert.equal(results.filter((r) => !r.isError).length, 1);
  const orders = (await call("get_order_history")).orders;
  assert.equal(orders.length, 1);
  assert.equal(orders[0].cart.total, d.price * 2);
  const order_id = orders[0].order_id;
  await call("track_order", { order_id }, "ORDER", other);
  await call("cancel_order", { order_id }, "ORDER", other);
  assert.equal((await call("cancel_order", { order_id })).status, "CANCELLED");
  await call("add_to_cart", {
    dish_id,
    quantity: Math.floor(2000 / d.price) + 1,
  });
  await call("place_order", { confirmation_id }, "CONFIRMATION");
  const high = await call("preview_order");
  assert(high.high_value);
  await call(
    "place_order",
    { confirmation_id: high.confirmation_id },
    "HIGH_VALUE",
  );
  await call("place_order", {
    confirmation_id: high.confirmation_id,
    acknowledge_high_value: true,
  });
  await client.close();
  await other.close();
  console.log(
    "Commerce, auth, safety, isolation and concurrent placement passed:",
    base,
  );
  if (process.argv.includes("--inspector")) {
    for (const method of ["tools/list", "tools/call"]) {
      try {
        const out = execFileSync(
          process.execPath,
          [
            "node_modules/@modelcontextprotocol/inspector/clients/launcher/build/index.js",
            "--cli",
            base + "/mcp",
            "--transport",
            "http",
            "--header",
            "Authorization: Bearer " + a,
            "--method",
            method,
            ...(method === "tools/call" ? ["--tool-name", "view_cart"] : []),
          ],
          {
            encoding: "utf8",
            timeout: 30000,
            stdio: "pipe",
            maxBuffer: 4000000,
          },
        );
        assert(
          out.includes(method === "tools/list" ? "add_to_cart" : "subtotal"),
        );
        console.log("Inspector", method, "passed");
      } catch (e) {
        console.error(
          String((e as { stderr?: string }).stderr ?? "Unexpected result")
            .replaceAll(a, "[redacted]")
            .slice(0, 450),
        );
        throw new Error("Inspector failed");
      }
    }
  }
}
main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
