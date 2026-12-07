import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

/**
 * One pool per process. In dev, Next.js hot reload re-evaluates modules,
 * so the pool is cached on globalThis to avoid leaking connections.
 */
const globalForDb = globalThis as unknown as { __ttPool?: Pool };

function createPool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL is not set. Copy .env.example to .env.local.");
  return new Pool({ connectionString: url, max: process.env.NODE_ENV === "production" ? 10 : 5 });
}

export const pool = globalForDb.__ttPool ?? createPool();
if (process.env.NODE_ENV !== "production") globalForDb.__ttPool = pool;

export const db = drizzle(pool, { schema });
export type DB = typeof db;
export { schema };
