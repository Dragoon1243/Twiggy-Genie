import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
const state = globalThis as typeof globalThis & { twiggyPool?: Pool };
export const pool = (state.twiggyPool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  idleTimeoutMillis: 8000,
  connectionTimeoutMillis: 10000,
  allowExitOnIdle: true,
}));
export const db = drizzle(pool);
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
