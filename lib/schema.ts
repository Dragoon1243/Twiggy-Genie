import {
  pgTable,
  text,
  uuid,
  integer,
  timestamp,
  jsonb,
  boolean,
  primaryKey,
  index,
} from "drizzle-orm/pg-core";
import type { Constraints, Profile, Dish, Restaurant, Status } from "./types";
import type { Cart } from "./policy";
const id = () => uuid().defaultRandom().primaryKey();
const date = () => timestamp({ withTimezone: true }).defaultNow().notNull();
export const users = pgTable("users", {
  id: id(),
  email: text().unique().notNull(),
  password: text(),
  created: date(),
});
const owner = () =>
  uuid()
    .notNull()
    .references(() => users.id, { onDelete: "cascade" });
export const profiles = pgTable("profiles", {
  uid: owner().primaryKey(),
  data: jsonb().$type<Profile>().notNull(),
  version: integer().default(1).notNull(),
});
const credential = () => ({
  hash: text().primaryKey(),
  uid: owner(),
  expires: date(),
  created: date(),
});
export const sessions = pgTable("sessions", credential());
export const tokens = pgTable(
  "mcp_tokens",
  {
    ...credential(),
    id: uuid().defaultRandom().unique().notNull(),
    kind: text().notNull(),
    scope: text(),
  },
  (t) => [index().on(t.uid)],
);
export const rate = pgTable("rate_limits", {
  key: text().primaryKey(),
  hits: integer().notNull(),
  until: date(),
});
export const restaurants = pgTable("restaurants", {
  id: text().primaryKey(),
  city: text().notNull(),
  data: jsonb().$type<Restaurant>().notNull(),
  description: text().notNull(),
});
export const dishes = pgTable(
  "dishes",
  {
    id: text().primaryKey(),
    restaurant: text()
      .notNull()
      .references(() => restaurants.id),
    data: jsonb().$type<Dish>().notNull(),
  },
  (t) => [index().on(t.restaurant)],
);
export const carts = pgTable("carts", {
  uid: owner().primaryKey(),
  version: integer().notNull().default(1),
});
export const limits = pgTable("cart_constraints", {
  uid: owner().primaryKey(),
  data: jsonb().$type<Constraints>().notNull().default({}),
});
export const items = pgTable(
  "cart_items",
  {
    uid: owner(),
    dish_id: text()
      .notNull()
      .references(() => dishes.id),
    quantity: integer().notNull(),
    participant: text().notNull().default(""),
  },
  (t) => [primaryKey({ columns: [t.uid, t.dish_id, t.participant] })],
);
export const confirmations = pgTable(
  "confirmations",
  {
    id: id(),
    uid: owner(),
    snapshot: jsonb().$type<Cart>().notNull(),
    profileVersion: integer().notNull(),
    created: date(),
    expires: date(),
    consumed: boolean().notNull().default(false),
    ack: boolean().notNull().default(false),
    channel: text().notNull(),
  },
  (t) => [index().on(t.uid)],
);
export const orders = pgTable(
  "orders",
  {
    id: id(),
    uid: owner(),
    confirmation: uuid()
      .references(() => confirmations.id)
      .unique()
      .notNull(),
    snapshot: jsonb().$type<Cart>().notNull(),
    status: text().$type<Status>().notNull(),
    created: date(),
  },
  (t) => [index().on(t.uid)],
);
const order = () =>
  uuid()
    .references(() => orders.id, { onDelete: "cascade" })
    .notNull();
export const orderItems = pgTable("order_items", {
  id: id(),
  uid: owner(),
  oid: order(),
  dish: jsonb().$type<Dish>().notNull(),
  quantity: integer().notNull(),
});
export const history = pgTable(
  "order_status_history",
  {
    uid: owner(),
    oid: order(),
    status: text().$type<Status>().notNull(),
    at: date(),
  },
  (t) => [primaryKey({ columns: [t.oid, t.status] })],
);
export const conversations = pgTable("conversations", {
  id: id(),
  uid: owner(),
  title: text().notNull(),
  updated: date(),
});
const chat = () =>
  uuid()
    .references(() => conversations.id, { onDelete: "cascade" })
    .notNull();
export type EventData = {
  name: string;
  ms: number;
  ok: boolean;
  result: Record<string, unknown>;
};
export const messages = pgTable("messages", {
  id: id(),
  uid: owner(),
  cid: chat(),
  role: text().$type<"user" | "assistant">().notNull(),
  content: text().notNull(),
  created: date(),
});
export const events = pgTable("tool_events", {
  id: id(),
  uid: owner(),
  cid: chat(),
  message: uuid()
    .references(() => messages.id, { onDelete: "cascade" })
    .notNull(),
  data: jsonb().$type<EventData>().notNull(),
  created: date(),
});
export const memory = pgTable("preference_memory", {
  uid: owner().primaryKey(),
  enabled: boolean().notNull().default(true),
  since: date(),
});
export const groups = pgTable("group_orders", {
  uid: owner().primaryKey(),
  hash: text().notNull().unique(),
  expires: date(),
  restaurant: text()
    .references(() => restaurants.id)
    .notNull(),
});
