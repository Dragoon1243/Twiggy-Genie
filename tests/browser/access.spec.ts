import { test, expect, request as playwrightRequest } from "@playwright/test";
import { randomUUID } from "node:crypto";
test("invites, bearer revocation, CSRF and high-value checkout", async ({
  request,
  baseURL,
}) => {
  const headers = { Origin: baseURL! };
  const guest = await playwrightRequest.newContext({
    baseURL,
    extraHTTPHeaders: headers,
  });
  const post = (path: string, data: object = {}) =>
    request.post("/api/" + path, { headers, data });
  const profile = {
    name: "Asha",
    city: "Pune",
    address: "Private address",
    diet: "veg",
    allergens: ["peanut"],
  };
  const signup = await post("signup", {
    profile,
    email: randomUUID() + "@example.invalid",
    password: randomUUID(),
  });
  expect(signup.status()).toBe(200);
  expect(
    (
      await request.post("/api/cart/clear", {
        headers: { Origin: "https://invalid.example" },
        data: {},
      })
    ).status(),
  ).toBe(403);
  const { token } = await (await post("tokens")).json();
  const [record] = await (await request.get("/api/tokens")).json();
  const verify = () =>
    guest.get("/mcp", { headers: { Authorization: "Bearer " + token } });
  expect((await verify()).status()).toBe(405);
  await post("tokens", { revoke: record.id });
  expect((await verify()).status()).toBe(401);
  const { dishes } = await (await post("restaurants")).json();
  const dish_id = dishes[0].id;
  await post("cart/add", { dish_id });
  const { invite } = await (await post("group")).json();
  const preview = await (await post("orders/preview")).json();
  const menu = await guest.post("/api/group", { data: { invite } });
  expect(menu.status()).toBe(200);
  expect(await menu.text()).not.toMatch(
    /Private address|Asha|confirmation_id|destination|email/,
  );
  expect((await guest.get("/api/orders")).status()).toBe(401);
  expect(
    (
      await guest.post("/api/orders/place", {
        data: { confirmation_id: preview.confirmation_id },
      })
    ).status(),
  ).toBe(401);
  const contribution = () =>
    guest.post("/api/group", { data: { invite, name: "Guest", dish_id } });
  expect((await contribution()).status()).toBe(200);
  expect(
    (
      await post("orders/place", { confirmation_id: preview.confirmation_id })
    ).status(),
  ).toBe(409);
  await post("group", { revoke: true });
  expect((await contribution()).status()).toBe(404);
  await post("cart/update", {
    dish_id,
    quantity: Math.ceil(2001 / dishes[0].price),
  });
  const { confirmation_id, high_value } = await (
    await post("orders/preview")
  ).json();
  expect(high_value).toBe(true);
  expect(
    await (
      await post("orders/place", {
        confirmation_id,
        acknowledge_high_value: true,
      })
    ).json(),
  ).toEqual({ needs_ack: true });
  expect((await (await request.get("/api/orders")).json()).orders).toHaveLength(
    0,
  );
  expect(
    (
      await post("orders/place", {
        confirmation_id,
        acknowledge_high_value: true,
      })
    ).status(),
  ).toBe(200);
  const prefs = async () => (await request.get("/api/preferences")).json();
  expect((await prefs()).usual.length).toBeGreaterThan(0);
  await post("memory", { choice: "clear" });
  expect(await prefs()).toMatchObject({ usual: [], average: null });
  await post("memory", { choice: "disable" });
  expect(await prefs()).toMatchObject({ enabled: false, usual: [] });
  await post("memory", { choice: "enable" });
  expect(await prefs()).toMatchObject({ enabled: true, usual: [] });
  expect((await (await request.get("/api/orders")).json()).orders).toHaveLength(
    1,
  );
  await guest.dispose();
});
