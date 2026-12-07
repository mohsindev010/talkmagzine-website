/**
 * Local development database: a real PostgreSQL engine (PGlite) exposed over TCP,
 * so the app, Drizzle migrations and scripts all use the same `pg` driver that
 * production (Neon) uses. Data persists in .data/pglite.
 *
 * Run: pnpm db:server   (leave it running while you develop)
 */
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { mkdirSync } from "node:fs";

const port = Number(process.env.PGLITE_PORT ?? 54329);
const dataDir = process.env.PGLITE_DIR ?? ".data/pglite";

async function main() {
  mkdirSync(dataDir, { recursive: true });
  const db = await PGlite.create({ dataDir });
  const server = new PGLiteSocketServer({ db, port, host: "127.0.0.1", maxConnections: 20 });
  await server.start();
  console.log(`PGlite dev database listening on 127.0.0.1:${port} (data: ${dataDir})`);

  const shutdown = async () => {
    await server.stop();
    await db.close();
    process.exit(0);
  };
  process.on("SIGINT", shutdown);
  process.on("SIGTERM", shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
