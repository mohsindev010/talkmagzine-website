/**
 * Retires articles: removes them from the site so their addresses return 404.
 *
 *   pnpm articles:retire --find "zupfadtazak" "ghetts"    # list matching articles (title or slug)
 *   pnpm articles:retire slug-one slug-two                # dry run: show what would be removed
 *   pnpm articles:retire slug-one slug-two --apply        # remove them
 *
 * Each removal works like Delete in the CMS: one transaction keeps the full row (body included) in
 * `revisions` (source "system"), drops the article's route, deletes the article (its category, tag,
 * author and related links go with it by cascade) and writes an audit entry. Nothing is redirected,
 * so the old address is a real 404, as the 2026-12-09 audit asks for retired content.
 */
import { Pool } from "pg";

const args = process.argv.slice(2);
const apply = args.includes("--apply");
const find = args.includes("--find");
const values = args.filter((a) => !a.startsWith("--"));

const pool = new Pool({ connectionString: process.env.DATABASE_URL });

async function main() {
  if (!values.length) throw new Error("Give search terms (with --find) or article slugs.");

  if (find) {
    const where = values.map((_, i) => `(lower(title) like $${i + 1} or lower(slug) like $${i + 1})`).join(" or ");
    const r = await pool.query(
      `select id, slug, title, status from articles where ${where} order by id`,
      values.map((t) => `%${t.toLowerCase().replace(/\s+/g, "%")}%`),
    );
    console.table(r.rows);
    return;
  }

  const r = await pool.query(`select id, slug, title, status from articles where slug = any($1) order by id`, [values]);
  const missing = values.filter((v) => !r.rows.some((row) => row.slug === v));
  console.table(r.rows);
  if (missing.length) console.log(`Not found (skipped): ${missing.join(", ")}`);
  if (!apply) {
    console.log(`Dry run: ${r.rows.length} article(s) would be removed. Add --apply to remove them.`);
    return;
  }

  const client = await pool.connect();
  try {
    await client.query("begin");
    for (const a of r.rows) {
      await client.query(
        `insert into revisions (entity, entity_id, snapshot, source, note)
         select 'article', a.id, jsonb_build_object('row', to_jsonb(a)), 'system', $2
         from articles a where a.id = $1`,
        [a.id, `Retired after the 2026-12-09 audit (was at /${a.slug}/)`],
      );
      await client.query(`delete from routes where kind = 'article' and ref_id = $1`, [a.id]);
      await client.query(`delete from articles where id = $1`, [a.id]);
      await client.query(
        `insert into audit_log (action, entity, entity_id, detail) values ('delete', 'article', $1, $2)`,
        [String(a.id), { path: `/${a.slug}/`, title: a.title, reason: "audit-2026-12-09" }],
      );
    }
    await client.query("commit");
    console.log(`Removed ${r.rows.length} article(s).`);
  } catch (e) {
    await client.query("rollback");
    throw e;
  } finally {
    client.release();
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
