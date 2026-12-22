import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
const state = globalThis as typeof globalThis & { twiggyPool?: Pool };
export const pool = (state.twiggyPool ??= new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 5,
  keepAlive: true,
  idleTimeoutMillis: 8000,
  connectionTimeoutMillis: 10000,
  allowExitOnIdle: true,
}));
// A suspended compute may close an idle socket. pg removes that connection
// and supplies another one on demand. Never replay a transaction here.
if (!pool.listenerCount("error")) {
  pool.on("error", () => console.warn("Idle PostgreSQL connection closed"));
}
export const db = drizzle(pool);
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];
