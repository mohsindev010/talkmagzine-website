/**
 * Files every local image into a folder for where it is used:
 *
 *   public/media/blog/        article featured images and the images inside articles
 *   public/media/pages/       images used only by a page
 *   public/media/tools/       calculator graphics (by filename: Net-Worth-…, Age-…, …)
 *   public/media/brand/       logos and favicon (by filename)
 *   public/media/authors/     author photos (linked by pnpm media:authors)
 *   public/media/unattached/  in the old WordPress library but used nowhere
 *
 *   pnpm media:organize              move files, update media.url, update body HTML
 *   pnpm media:organize --dry-run    report the planned moves only
 *
 * Folders are flat: no folder per article. When two files share a name (WordPress
 * reused names like image.png), the later one is prefixed with its article or page
 * name, e.g. blog/eu-digital-identity-wallet-guide-image.png.
 *
 * Run after media:download and media:articles (`pnpm media:sync` runs all three).
 * Repeatable: files already in their folder stay put. media.legacyUrl and each image's
 * data-legacy-src keep the original address, so nothing loses its source.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmdirSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";
import { asc, eq, isNotNull } from "drizzle-orm";
import { db, pool, schema as s } from "../src/db";
import { listImageSources, rewriteImageSources } from "../src/lib/content/media-rewrite";
import { MEDIA_PREFIX, PUBLIC_DIR, cleanFileName, diskPathFor, sha256 } from "./lib/media-files";

const DRY = process.argv.includes("--dry-run");
const OUT = join("scripts", "import-wordpress", "out");

const TOOL_NAME = /^(net-worth|estimated-net-worth|age-|exact-age|days-until|life-milestone|historical-wealth|income-source|live-celebrity)/i;
const BRAND_NAME = /(logo|favicon)/i;

type Folder = "blog" | "pages" | "tools" | "brand" | "authors" | "unattached";
type Plan = { id: number; from: string; to: string; folder: Folder; owner?: string };

const relOf = (url: string) => url.replace(/^\//, "");
const pageSlug = (path: string) => cleanFileName(path.replace(/\//g, " ").trim().replace(/\s+/g, "-"), "home");

async function main() {
  const media = await db
    .select({ id: s.media.id, url: s.media.url, checksum: s.media.checksum })
    .from(s.media)
    .where(isNotNull(s.media.url))
    .orderBy(asc(s.media.id));
  const idByUrl = new Map(media.map((m) => [m.url!, m.id]));

  // Who uses each image. Featured image wins, then the first article body, then a page.
  const owner = new Map<number, { folder: Folder; name: string }>();
  for (const a of await db.select({ slug: s.authors.slug, portraitId: s.authors.portraitId }).from(s.authors)) {
    if (a.portraitId) owner.set(a.portraitId, { folder: "authors", name: a.slug });
  }
  const articles = await db
    .select({ id: s.articles.id, slug: s.articles.slug, featured: s.articles.featuredMediaId, bodyHtml: s.articles.bodyHtml })
    .from(s.articles)
    .orderBy(asc(s.articles.id));
  for (const a of articles) if (a.featured && !owner.has(a.featured)) owner.set(a.featured, { folder: "blog", name: a.slug });
  for (const a of articles) {
    for (const src of listImageSources(a.bodyHtml)) {
      const id = idByUrl.get(src);
      if (id && !owner.has(id)) owner.set(id, { folder: "blog", name: a.slug });
    }
  }
  const pages = await db.select({ path: s.pages.path, bodyHtml: s.pages.bodyHtml }).from(s.pages).orderBy(asc(s.pages.id));
  for (const p of pages) {
    for (const src of listImageSources(p.bodyHtml)) {
      const id = idByUrl.get(src);
      if (id && !owner.has(id)) owner.set(id, { folder: "pages", name: pageSlug(p.path) });
    }
  }

  // Plan each file's home in a flat folder. Names stay as they are unless two files clash.
  const taken = new Set<string>();
  const plans: Plan[] = [];
  for (const m of media) {
    const from = relOf(m.url!);
    const file = posix.basename(from);
    const o = owner.get(m.id);
    const folder: Folder = o?.folder ?? (TOOL_NAME.test(file) ? "tools" : BRAND_NAME.test(file) ? "brand" : "unattached");
    const dir = posix.join(MEDIA_PREFIX, folder);
    let to = posix.join(dir, file);
    if (taken.has(to.toLowerCase()) && o) to = posix.join(dir, `${o.name}-${file}`);
    if (taken.has(to.toLowerCase())) {
      const ext = posix.extname(file);
      to = posix.join(dir, `${posix.basename(to, ext)}-${m.id}${ext}`);
    }
    taken.add(to.toLowerCase());
    plans.push({ id: m.id, from, to, folder, owner: o?.name });
  }

  const moves = plans.filter((p) => p.from !== p.to);
  const missing: Plan[] = [];
  if (!DRY) {
    // Move files first; a record is only updated once its file is in place.
    for (const p of moves) {
      const src = diskPathFor(p.from);
      const dst = diskPathFor(p.to);
      if (!existsSync(src)) {
        missing.push(p);
        continue;
      }
      if (existsSync(dst) && sha256(readFileSync(dst)) !== sha256(readFileSync(src))) {
        throw new Error(`Refusing to overwrite a different file at ${p.to}`);
      }
      mkdirSync(dirname(dst), { recursive: true });
      renameSync(src, dst);
      await db.update(s.media).set({ url: `/${p.to}`, updatedAt: new Date() }).where(eq(s.media.id, p.id));
    }

    // Point bodies at the new addresses (system change: importedAt moves with updatedAt).
    const moved = new Map(moves.filter((p) => !missing.includes(p)).map((p) => [`/${p.from}`, `/${p.to}`]));
    const lookup = (src: string) => moved.get(src);
    for (const a of articles) {
      const r = rewriteImageSources(a.bodyHtml, lookup, { includeLocal: true });
      if (!r.replaced) continue;
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx.update(s.articles).set({ bodyHtml: r.html, updatedAt: now, importedAt: now }).where(eq(s.articles.id, a.id));
        await tx.insert(s.revisions).values({ entity: "article", entityId: a.id, source: "system", snapshot: { bodyHtml: r.html }, note: `Images moved into media folders (${r.replaced})` });
      });
    }
    const pageRows = await db.select({ id: s.pages.id, bodyHtml: s.pages.bodyHtml }).from(s.pages);
    for (const p of pageRows) {
      const r = rewriteImageSources(p.bodyHtml, lookup, { includeLocal: true });
      if (!r.replaced) continue;
      const now = new Date();
      await db.transaction(async (tx) => {
        await tx.update(s.pages).set({ bodyHtml: r.html, updatedAt: now, importedAt: now }).where(eq(s.pages.id, p.id));
        await tx.insert(s.revisions).values({ entity: "page", entityId: p.id, source: "system", snapshot: { bodyHtml: r.html }, note: `Images moved into media folders (${r.replaced})` });
      });
    }
    removeEmptyDirs(join(PUBLIC_DIR, MEDIA_PREFIX));
  }

  const byFolder = Object.fromEntries((["blog", "pages", "tools", "brand", "authors", "unattached"] as Folder[]).map((f) => [f, plans.filter((p) => p.folder === f).length]));
  const summary = { mode: DRY ? "dry-run" : "normal", total: plans.length, moved: DRY ? 0 : moves.length - missing.length, wouldMove: DRY ? moves.length : 0, missingFiles: missing.length, ...byFolder };
  mkdirSync(OUT, { recursive: true });
  writeFileSync(
    join(OUT, "media-organize-report-latest.md"),
    [
      "# Media organise report",
      "",
      ...Object.entries(summary).map(([k, v]) => `- **${k}**: ${v}`),
      "",
      missing.length ? `## Missing files (${missing.length})\n\n${missing.map((p) => `- ${p.from}`).join("\n")}\n` : "",
      "## Placement",
      "",
      "| folder | path | was |",
      "|---|---|---|",
      ...plans.map((p) => `| ${p.folder} | /${p.to} | ${p.from === p.to ? "—" : `/${p.from}`} |`),
    ].join("\n"),
  );
  console.log(summary);
  console.log(`Report: ${join(OUT, "media-organize-report-latest.md")}`);
}

function removeEmptyDirs(dir: string): boolean {
  if (!existsSync(dir)) return true;
  const empty = readdirSync(dir, { withFileTypes: true })
    .map((e) => (e.isDirectory() ? removeEmptyDirs(join(dir, e.name)) : false))
    .every(Boolean);
  if (empty && dir !== join(PUBLIC_DIR, MEDIA_PREFIX)) rmdirSync(dir);
  return empty;
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
