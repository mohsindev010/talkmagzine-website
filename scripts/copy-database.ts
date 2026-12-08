/**
 * Copies every row from one TalkTrend database to another (e.g. local PGlite → Neon).
 *
 *   pnpm db:copy                       # from the local PGlite server to DATABASE_URL
 *   SOURCE_DATABASE_URL=… pnpm db:copy # from another database
 *
 * The target must already have the tables (run `pnpm db:migrate` against it first) and
 * must be empty: the script refuses to write into a table that already has rows, so it
 * can never overwrite or mix in data. Rows travel as JSON (to_jsonb → jsonb_populate_recordset),
 * so every column type, including json, arrays and bytea, arrives unchanged (generated columns
 * are left for the target to compute). Tables are copied
 * parents first (by their foreign keys), ids are kept, and id sequences are moved past the
 * highest copied id so new rows don't collide. Afterwards each table's row count is compared.
 */
import { Pool, type PoolClient } from "pg";

const LOCAL = "postgres://postgres:postgres@127.0.0.1:54329/postgres";
const BATCH = 200;

const q = (name: string) => `"${name.replace(/"/g, '""')}"`;

async function tablesOf(c: PoolClient): Promise<string[]> {
  const r = await c.query(`select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1`);
  return r.rows.map((x) => x.table_name as string);
}

/** Parents before children. Self-references are ignored here and handled by row order. */
async function copyOrder(c: PoolClient, tables: string[]): Promise<string[]> {
  const r = await c.query(`
    select child.relname as child, parent.relname as parent
    from pg_constraint con
    join pg_class child on child.oid = con.conrelid
    join pg_class parent on parent.oid = con.confrelid
    join pg_namespace n on n.oid = child.relnamespace
    where con.contype = 'f' and n.nspname = 'public'`);
  const deps = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const { child, parent } of r.rows) if (child !== parent) deps.get(child)?.add(parent);
  const done: string[] = [];
  while (done.length < tables.length) {
    const ready = tables.filter((t) => !done.includes(t) && [...deps.get(t)!].every((p) => done.includes(p)));
    if (!ready.length) throw new Error(`Circular foreign keys between: ${tables.filter((t) => !done.includes(t)).join(", ")}`);
    done.push(...ready);
  }
  return done;
}

async function main() {
  const sourceUrl = process.env.SOURCE_DATABASE_URL || LOCAL;
  const targetUrl = process.env.DATABASE_URL;
  if (!targetUrl) throw new Error("DATABASE_URL (the target) is not set.");
  if (sourceUrl === targetUrl) throw new Error("Source and target are the same database.");

  const source = new Pool({ connectionString: sourceUrl, max: 1 });
  const target = new Pool({ connectionString: targetUrl, max: 1 });
  const s = await source.connect();
  const t = await target.connect();
  try {
    const sourceTables = await tablesOf(s);
    const targetTables = new Set(await tablesOf(t));
    const missing = sourceTables.filter((x) => !targetTables.has(x));
    if (missing.length) throw new Error(`Target is missing tables (run pnpm db:migrate on it first): ${missing.join(", ")}`);

    // Refuse to touch a target that already holds data.
    for (const table of sourceTables) {
      const n = (await t.query(`select count(*)::int n from ${q(table)}`)).rows[0].n as number;
      if (n > 0) throw new Error(`Target table "${table}" already has ${n} rows. The target must be empty; nothing was copied.`);
    }

    const order = await copyOrder(t, sourceTables);
    await t.query("begin");
    for (const table of order) {
      // Primary-key order keeps self-references (parent rows first) valid.
      const pk = await s.query(
        `select a.attname from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any(i.indkey)
         where i.indrelid = $1::regclass and i.indisprimary`,
        [table],
      );
      const orderBy = pk.rows.length ? `order by ${pk.rows.map((r) => q(r.attname)).join(", ")}` : "";
      // Generated columns (e.g. the articles' search vector) are rebuilt by the target itself.
      const cols = (
        await t.query(
          `select attname from pg_attribute where attrelid = $1::regclass and attnum > 0 and not attisdropped and attgenerated = '' order by attnum`,
          [table],
        )
      ).rows.map((r) => q(r.attname)).join(", ");
      const total = (await s.query(`select count(*)::int n from ${q(table)}`)).rows[0].n as number;
      for (let offset = 0; offset < total; offset += BATCH) {
        const rows = await s.query(`select to_jsonb(x) as j from (select * from ${q(table)} ${orderBy} limit ${BATCH} offset ${offset}) x`);
        await t.query(
          `insert into ${q(table)} (${cols}) overriding system value select ${cols} from jsonb_populate_recordset(null::${q(table)}, $1::jsonb)`,
          [JSON.stringify(rows.rows.map((r) => r.j))],
        );
      }
      if (total) console.log(`  ${table}: ${total}`);
    }

    // Move id sequences past the copied ids.
    const seqs = await t.query(`
      select c.relname as tbl, a.attname as col, pg_get_serial_sequence(quote_ident(c.relname), a.attname) as seq
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      where n.nspname = 'public' and c.relkind = 'r' and pg_get_serial_sequence(quote_ident(c.relname), a.attname) is not null`);
    for (const { tbl, col, seq } of seqs.rows) {
      await t.query(`select setval($1, coalesce((select max(${q(col)}) from ${q(tbl)}), 0) + 1, false)`, [seq]);
    }
    await t.query("commit");

    // Check: every table has the same number of rows on both sides.
    let bad = 0;
    for (const table of sourceTables) {
      const a = (await s.query(`select count(*)::int n from ${q(table)}`)).rows[0].n;
      const b = (await t.query(`select count(*)::int n from ${q(table)}`)).rows[0].n;
      if (a !== b) {
        bad++;
        console.error(`  MISMATCH ${table}: source ${a}, target ${b}`);
      }
    }
    if (bad) throw new Error(`${bad} table(s) differ after copying.`);
    console.log(`Copied ${sourceTables.length} tables; row counts match. Sequences reset: ${seqs.rows.length}.`);
  } catch (err) {
    await t.query("rollback").catch(() => {});
    throw err;
  } finally {
    s.release();
    t.release();
    await source.end();
    await target.end();
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
