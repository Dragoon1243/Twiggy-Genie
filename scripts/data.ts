import "./env";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { z } from "zod";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { migrationURL } from "../lib/database-url";
import { sql, count } from "drizzle-orm";
import { db, pool } from "../lib/db";
import { rest, dish } from "../lib/types";
import { restaurants, dishes } from "../lib/schema";

const load = (file: string) =>
  JSON.parse(readFileSync("data/twiggy_genie_v1/" + file + ".json", "utf8"));
async function main() {
  assert(process.env.DATABASE_URL, "DATABASE_URL required");
  if (process.argv[2] === "migrate") {
    const direct = new Pool({
      connectionString: migrationURL(process.env.DATABASE_URL),
      connectionTimeoutMillis: 15000,
      max: 1,
    });
    try {
      await migrate(drizzle(direct), { migrationsFolder: "drizzle" });
    } finally {
      await direct.end();
    }
    console.log("Migrations applied");
    return;
  }
  const rs = z.array(rest).length(120).parse(load("restaurants"));
  const ds = z.array(dish).length(3000).parse(load("dishes"));
  rs.forEach(({ id }, i) => {
    assert.equal(id, "R" + String(i + 1).padStart(3, "0"));
    assert.equal(ds.filter((d) => d.restaurant_id === id).length, 25);
  });
  ds.forEach(({ id }, i) =>
    assert.equal(id, "D" + String(i + 1).padStart(4, "0")),
  );
  await db.transaction(async (tx) => {
    await tx
      .insert(restaurants)
      .values(
        rs.map(({ description, ...data }) => ({
          id: data.id,
          city: data.city,
          data,
          description,
        })),
      )
      .onConflictDoUpdate({
        target: restaurants.id,
        set: {
          city: sql`excluded.city`,
          data: sql`excluded.data`,
          description: sql`excluded.description`,
        },
      });
    for (let i = 0; i < ds.length; i += 500)
      await tx
        .insert(dishes)
        .values(
          ds.slice(i, i + 500).map((data) => ({
            id: data.id,
            restaurant: data.restaurant_id,
            data,
          })),
        )
        .onConflictDoUpdate({
          target: dishes.id,
          set: {
            restaurant: sql`excluded.restaurant`,
            data: sql`excluded.data`,
          },
        });
    for (const [table, n] of [
      [restaurants, 120],
      [dishes, 3000],
    ] as const)
      assert.equal((await tx.select({ n: count() }).from(table))[0].n, n);
  });
  console.log(
    "Verified",
    rs.length,
    "restaurants,",
    rs.filter((r) => r.is_open).length,
    "open,",
    ds.length,
    "dishes",
  );
}
main()
  .catch((error: unknown) => {
    // Database errors can carry connection parameters or large seed payloads.
    const cause = (error as { cause?: { code?: string } })?.cause ?? error;
    const code = (cause as { code?: string })?.code;
    console.error(
      "Catalogue setup failed",
      code ?? "Check DATABASE_URL and schema",
    );
    process.exitCode = 1;
  })
  .finally(() => pool.end());
