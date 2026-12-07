/**
 * WordPress → TalkTrend CMS importer.
 *
 *   pnpm import:wp               fetch live data, write to the database, write reports
 *   pnpm import:wp --dry-run     fetch and transform only; no database writes
 *   pnpm import:wp --offline     reuse the last source snapshot instead of fetching
 *   pnpm import:wp --force       overwrite records that editors changed after the last import
 *
 * Repeatable: every record is keyed by its WordPress ID, so re-running updates
 * instead of duplicating (roadmap A02). Records edited in the CMS since their last
 * import are skipped and listed as conflicts unless --force is given.
 *
 * Source limits: the public REST API only exposes published content and hides
 * /users. Drafts, private posts, menus, redirects and plugin settings need an
 * authorized WordPress export; the report records this.
 */
import { mkdirSync, writeFileSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { eq, sql } from "drizzle-orm";
import { db, pool, schema as s } from "../../src/db";
import { sanitizeBody, htmlToText, decodeText, findUnsupported, slugify } from "../../src/lib/content/html";
import { normalizePath, articlePath, isReservedPath, TOOL_PATHS } from "../../src/lib/content/routes";
import { rewriteImageSources } from "../../src/lib/content/media-rewrite";

const args = new Set(process.argv.slice(2));
const DRY = args.has("--dry-run");
const OFFLINE = args.has("--offline");
const FORCE = args.has("--force");
const SOURCE = (process.env.WP_SOURCE_URL ?? "https://talktrendmagazine.com").replace(/\/+$/, "");
const OUT = join("scripts", "import-wordpress", "out");
const SNAP = join(OUT, "snapshot");
const startedAt = new Date();

type WpRendered = { rendered: string };
type WpPost = {
  id: number; date_gmt: string; modified_gmt: string; slug: string; status: string; link: string;
  title: WpRendered; content: WpRendered; excerpt: WpRendered; author: number; featured_media: number;
  categories?: number[]; tags?: number[]; sticky?: boolean;
  yoast_head_json?: { title?: string; description?: string; canonical?: string; robots?: Record<string, string>;
    schema?: { "@graph"?: Array<Record<string, unknown>> } };
};
type WpTerm = { id: number; name: string; slug: string; description: string; parent: number; count: number };
type WpMedia = { id: number; source_url: string; alt_text: string; caption: WpRendered; mime_type: string;
  media_details?: { width?: number; height?: number; file?: string } };

const report = {
  source: SOURCE,
  startedAt: startedAt.toISOString(),
  mode: DRY ? "dry-run" : "write",
  sourceCounts: {} as Record<string, Record<string, number>>,
  written: { categories: 0, tags: 0, authors: 0, media: 0, articles: 0, pages: 0 },
  unchanged: 0,
  conflicts: [] as { type: string; wpId: number; slug: string; reason: string }[],
  exceptions: [] as { type: string; wpId: number; slug?: string; issue: string }[],
  unsupported: {} as Record<string, string[]>, // structure -> slugs
  reviewQueue: [] as { type: string; wpId: number; path: string; reason: string }[],
  sourceLimits: [
    "Public REST API exposes published content only: drafts, scheduled and private items need an authorized WordPress export.",
    "/wp-json/wp/v2/users is hidden; authors were reconstructed from Yoast schema on each post.",
    "Menus, redirect rules, comments and plugin settings are not available from the public API.",
    "Image files are copied separately: pnpm media:download (library) and pnpm media:articles (article bodies).",
  ],
};

// ---------------- fetching ----------------
async function getJson(url: string, attempt = 1): Promise<{ data: unknown; totalPages: number }> {
  const res = await fetch(url, { headers: { "User-Agent": "TalkTrendMigration/1.0", Accept: "application/json" } });
  if (!res.ok) {
    if (attempt < 4 && (res.status >= 500 || res.status === 429)) {
      await new Promise((r) => setTimeout(r, 1500 * attempt));
      return getJson(url, attempt + 1);
    }
    throw new Error(`${res.status} ${res.statusText} for ${url}`);
  }
  const type = res.headers.get("content-type") ?? "";
  if (!type.includes("json")) throw new Error(`Expected JSON from ${url}, got ${type} (bot challenge?)`);
  return { data: await res.json(), totalPages: Number(res.headers.get("x-wp-totalpages") ?? 1) };
}

async function fetchAll<T>(type: string, query: string): Promise<T[]> {
  const file = join(SNAP, `${type}.json`);
  if (OFFLINE) {
    if (!existsSync(file)) throw new Error(`No snapshot for ${type}; run without --offline first.`);
    return JSON.parse(readFileSync(file, "utf8")) as T[];
  }
  const all: T[] = [];
  let page = 1;
  let total = 1;
  do {
    const { data, totalPages } = await getJson(`${SOURCE}/wp-json/wp/v2/${type}?per_page=100&page=${page}&${query}`);
    all.push(...(data as T[]));
    total = totalPages;
    process.stdout.write(`  ${type}: page ${page}/${total} (${all.length})\r`);
    page++;
    await new Promise((r) => setTimeout(r, 300)); // be polite to the live site
  } while (page <= total);
  process.stdout.write("\n");
  writeFileSync(file, JSON.stringify(all));
  return all;
}

function countBy<T>(items: T[], key: (t: T) => string): Record<string, number> {
  const out: Record<string, number> = {};
  for (const i of items) out[key(i)] = (out[key(i)] ?? 0) + 1;
  return out;
}

function fingerprint(v: unknown): string {
  return createHash("sha256").update(JSON.stringify(v)).digest("hex");
}

function mapStatus(wp: string): (typeof s.workflowEnum.enumValues)[number] {
  if (wp === "publish") return "published";
  if (wp === "future") return "scheduled";
  return "draft"; // draft, pending, private: never published by the importer
}

function noteUnsupported(slug: string, html: string) {
  for (const u of findUnsupported(html)) (report.unsupported[u] ??= []).push(slug);
}

/** True when an editor changed the record after the importer last wrote it. */
function editedSinceImport(row: { updatedAt: Date; importedAt: Date | null } | undefined) {
  return !!row && !!row.importedAt && row.updatedAt.getTime() - row.importedAt.getTime() > 2000;
}

// ---------------- main ----------------
async function main() {
  mkdirSync(SNAP, { recursive: true });
  console.log(`${DRY ? "[dry run] " : ""}Importing from ${SOURCE}${OFFLINE ? " (offline snapshot)" : ""}`);

  const categories = await fetchAll<WpTerm>("categories", "_fields=id,name,slug,description,parent,count");
  const tags = await fetchAll<WpTerm>("tags", "_fields=id,name,slug,description,parent,count");
  const mediaItems = await fetchAll<WpMedia>("media", "_fields=id,source_url,alt_text,caption,mime_type,media_details");
  const posts = await fetchAll<WpPost>("posts", "status=publish");
  const pages = await fetchAll<WpPost>("pages", "status=publish");

  report.sourceCounts = {
    posts: countBy(posts, (p) => p.status),
    pages: countBy(pages, (p) => p.status),
    categories: { total: categories.length },
    tags: { total: tags.length },
    media: countBy(mediaItems, (m) => m.mime_type.split("/")[0]),
  };

  // Transform everything first so a dry run reports exactly what a write would do.
  const now = new Date();
  const authorsByWpId = new Map<number, { name: string; slug: string; bio: string | null }>();
  for (const p of posts) {
    const graph = p.yoast_head_json?.schema?.["@graph"] ?? [];
    const person = graph.find((n) => [n["@type"]].flat().includes("Person")) as
      | { name?: string; url?: string; description?: string }
      | undefined;
    if (!person?.name || authorsByWpId.has(p.author)) continue;
    const fromUrl = person.url ? /\/author\/([^/]+)\/?/.exec(person.url)?.[1] : undefined;
    authorsByWpId.set(p.author, {
      name: decodeText(person.name),
      slug: fromUrl ?? slugify(person.name),
      bio: person.description ? decodeText(person.description) : null,
    });
  }
  for (const p of posts) {
    if (!authorsByWpId.has(p.author)) {
      report.exceptions.push({ type: "post", wpId: p.id, slug: p.slug, issue: `author ${p.author} not identifiable from schema` });
    }
  }

  if (DRY) {
    for (const p of [...posts, ...pages]) noteUnsupported(p.slug, p.content.rendered);
    return finish();
  }

  // Reserve tool paths before any content can claim them.
  for (const path of TOOL_PATHS) {
    await db.insert(s.routes).values({ path, kind: "tool" }).onConflictDoNothing();
  }
  await db.insert(s.routes).values({ path: "/", kind: "system" }).onConflictDoNothing();

  // ---- categories ----
  const catId = new Map<number, number>();
  for (const [i, c] of categories.entries()) {
    const values = {
      legacyWpId: c.id, name: decodeText(c.name), slug: c.slug, description: decodeText(c.description) || null,
      displayOrder: i, updatedAt: now,
    };
    const [row] = await db.insert(s.categories).values(values)
      .onConflictDoUpdate({ target: s.categories.legacyWpId, set: { name: values.name, slug: values.slug, description: values.description, updatedAt: now } })
      .returning({ id: s.categories.id });
    catId.set(c.id, row.id);
    report.written.categories++;
  }
  // parents in a second pass, once every id is known
  for (const c of categories) {
    if (c.parent && catId.has(c.parent)) {
      await db.update(s.categories).set({ parentId: catId.get(c.parent)! }).where(eq(s.categories.id, catId.get(c.id)!));
    }
  }

  // ---- tags ----
  const tagId = new Map<number, number>();
  for (const t of tags) {
    const values = { legacyWpId: t.id, name: decodeText(t.name), slug: t.slug, description: decodeText(t.description) || null };
    const [row] = await db.insert(s.tags).values(values)
      .onConflictDoUpdate({ target: s.tags.legacyWpId, set: { name: values.name, slug: values.slug, description: values.description } })
      .returning({ id: s.tags.id });
    tagId.set(t.id, row.id);
    report.written.tags++;
  }

  // ---- authors ----
  const authorId = new Map<number, number>();
  for (const [wpId, a] of authorsByWpId) {
    const [existing] = await db.select().from(s.authors).where(eq(s.authors.legacyWpId, wpId));
    if (existing) {
      authorId.set(wpId, existing.id); // never overwrite an edited public profile
      continue;
    }
    const [row] = await db.insert(s.authors).values({ legacyWpId: wpId, name: a.name, slug: a.slug, bio: a.bio })
      .returning({ id: s.authors.id });
    authorId.set(wpId, row.id);
    report.written.authors++;
  }

  // Images already copied to public/media (pnpm media:download / media:articles) keep their
  // local address on re-import instead of reverting to WordPress or Google Docs links.
  const localCopies = new Map(
    (await db.select({ legacyUrl: s.media.legacyUrl, url: s.media.url }).from(s.media))
      .filter((m): m is { legacyUrl: string; url: string } => !!m.legacyUrl && !!m.url)
      .map((m) => [m.legacyUrl, m.url]),
  );
  const localImages = (html: string) => rewriteImageSources(html, (src) => localCopies.get(src)).html;

  // ---- media (metadata only; files are copied by pnpm media:download) ----
  const mediaId = new Map<number, number>();
  for (const m of mediaItems) {
    const values = {
      legacyWpId: m.id, legacyUrl: m.source_url, filename: m.media_details?.file ?? m.source_url.split("/").pop() ?? null,
      mimeType: m.mime_type, width: m.media_details?.width ?? null, height: m.media_details?.height ?? null,
      alt: decodeText(m.alt_text), caption: htmlToText(m.caption?.rendered ?? "") || null, updatedAt: now,
    };
    const [row] = await db.insert(s.media).values(values)
      .onConflictDoUpdate({ target: s.media.legacyWpId, set: { legacyUrl: values.legacyUrl, width: values.width, height: values.height, mimeType: values.mimeType, filename: values.filename } })
      .returning({ id: s.media.id });
    mediaId.set(m.id, row.id);
    report.written.media++;
  }

  // ---- articles ----
  for (const p of posts) {
    const slug = decodeURIComponent(p.slug);
    const path = articlePath(slug);
    noteUnsupported(slug, p.content.rendered);

    if (normalizePath(p.link) !== path) {
      report.exceptions.push({ type: "post", wpId: p.id, slug, issue: `permalink ${p.link} is not root-level; redirect needed` });
    }
    if (isReservedPath(path)) {
      report.exceptions.push({ type: "post", wpId: p.id, slug, issue: "slug collides with a reserved system/tool path" });
      continue;
    }
    if (!authorId.has(p.author)) continue; // already in exceptions

    const [existing] = await db.select({ id: s.articles.id, updatedAt: s.articles.updatedAt, importedAt: s.articles.importedAt, importHash: s.articles.importHash })
      .from(s.articles).where(eq(s.articles.legacyWpId, p.id));
    if (editedSinceImport(existing) && !FORCE) {
      report.conflicts.push({ type: "post", wpId: p.id, slug, reason: "edited in CMS after last import; skipped (use --force to overwrite)" });
      continue;
    }

    const bodyHtml = localImages(sanitizeBody(p.content.rendered, { siteOrigin: SOURCE }));
    const title = decodeText(p.title.rendered);
    const wpCats = (p.categories ?? []).filter((id) => catId.has(id));
    const yoast = p.yoast_head_json ?? {};
    const seoTitle = yoast.title ? decodeText(yoast.title) : null;
    const values = {
      legacyWpId: p.id,
      legacyUrl: p.link,
      title,
      slug,
      excerpt: htmlToText(p.excerpt.rendered).replace(/\s*\[(?:…|&hellip;|\.\.\.)\]\s*$/, "…") || null,
      bodyHtml,
      bodyText: htmlToText(bodyHtml),
      status: mapStatus(p.status),
      primaryCategoryId: wpCats.length ? catId.get(wpCats[0])! : null,
      featuredMediaId: p.featured_media ? (mediaId.get(p.featured_media) ?? null) : null,
      // WordPress *_gmt fields are UTC without a zone marker; keep their original meaning.
      publishedAt: new Date(p.date_gmt + "Z"),
      seoTitle: seoTitle && seoTitle !== title ? seoTitle : null,
      seoDescription: yoast.description ? decodeText(yoast.description) : null,
      noindex: yoast.robots?.index === "noindex",
      importedAt: now,
      updatedAt: now,
      importHash: "",
    };
    const { importedAt: _i, updatedAt: _u, importHash: _h, ...stable } = values;
    values.importHash = fingerprint({ stable, author: p.author, cats: wpCats, tags: p.tags ?? [] });
    if (existing?.importHash === values.importHash) {
      report.unchanged++;
      continue;
    }
    if (!values.featuredMediaId && p.featured_media) {
      report.exceptions.push({ type: "post", wpId: p.id, slug, issue: `featured media ${p.featured_media} not found in media library` });
    }

    await db.transaction(async (tx) => {
      const [row] = await tx.insert(s.articles).values(values)
        .onConflictDoUpdate({ target: s.articles.legacyWpId, set: { ...values, legacyWpId: undefined } })
        .returning({ id: s.articles.id });

      // route registry: claim or confirm /slug/
      const [route] = await tx.select().from(s.routes).where(eq(s.routes.path, path));
      if (route && !(route.kind === "article" && route.refId === row.id)) {
        report.exceptions.push({ type: "post", wpId: p.id, slug, issue: `path ${path} already owned by ${route.kind} ${route.refId ?? ""}` });
      } else if (!route) {
        await tx.delete(s.routes).where(sql`${s.routes.kind} = 'article' and ${s.routes.refId} = ${row.id}`);
        await tx.insert(s.routes).values({ path, kind: "article", refId: row.id });
      }

      await tx.delete(s.articleAuthors).where(eq(s.articleAuthors.articleId, row.id));
      await tx.insert(s.articleAuthors).values({ articleId: row.id, authorId: authorId.get(p.author)!, position: 0 });

      await tx.delete(s.articleCategories).where(eq(s.articleCategories.articleId, row.id));
      const extra = wpCats.slice(1).map((c) => ({ articleId: row.id, categoryId: catId.get(c)! }));
      if (extra.length) await tx.insert(s.articleCategories).values(extra);

      await tx.delete(s.articleTags).where(eq(s.articleTags.articleId, row.id));
      const t = (p.tags ?? []).filter((id) => tagId.has(id)).map((id) => ({ articleId: row.id, tagId: tagId.get(id)! }));
      if (t.length) await tx.insert(s.articleTags).values(t);

      await tx.insert(s.revisions).values({
        entity: "article", entityId: row.id, source: "import",
        snapshot: { ...values, wpModifiedGmt: p.modified_gmt }, note: `Imported from WordPress post ${p.id}`,
      });
    });
    report.written.articles++;
  }

  // ---- pages ----
  const ownerReview = new Set(["/about-us/", "/contact-us/", "/write-for-us/", "/privacy-policy/", "/terms-and-conditions/"]);
  for (const p of pages) {
    const path = normalizePath(p.link);
    noteUnsupported(path, p.content.rendered);
    if (path === "/") {
      report.reviewQueue.push({ type: "page", wpId: p.id, path, reason: "WordPress front page; replaced by the CMS homepage. Not imported." });
      continue;
    }
    const isTool = (TOOL_PATHS as readonly string[]).includes(path);
    const [existing] = await db.select({ id: s.pages.id, updatedAt: s.pages.updatedAt, importedAt: s.pages.importedAt, importHash: s.pages.importHash })
      .from(s.pages).where(eq(s.pages.legacyWpId, p.id));
    if (editedSinceImport(existing) && !FORCE) {
      report.conflicts.push({ type: "page", wpId: p.id, slug: path, reason: "edited in CMS after last import; skipped" });
      continue;
    }
    const values = {
      legacyWpId: p.id, title: decodeText(p.title.rendered), path,
      pageType: isTool ? "tool-copy" : ownerReview.has(path) ? "policy" : "standard",
      bodyHtml: localImages(sanitizeBody(p.content.rendered, { siteOrigin: SOURCE })),
      status: mapStatus(p.status),
      publishedAt: new Date(p.date_gmt + "Z"),
      seoTitle: p.yoast_head_json?.title ? decodeText(p.yoast_head_json.title) : null,
      seoDescription: p.yoast_head_json?.description ? decodeText(p.yoast_head_json.description) : null,
      needsOwnerReview: ownerReview.has(path),
      importedAt: now, updatedAt: now, importHash: "",
    };
    const { importedAt: _pi, updatedAt: _pu, importHash: _ph, ...pageStable } = values;
    values.importHash = fingerprint(pageStable);
    if (existing?.importHash === values.importHash) {
      report.unchanged++;
      continue;
    }
    if (ownerReview.has(path)) {
      report.reviewQueue.push({ type: "page", wpId: p.id, path, reason: "Institutional/policy text: owner must verify publisher identity, address and legal claims (roadmap F08)." });
    } else if (!isTool) {
      report.reviewQueue.push({ type: "page", wpId: p.id, path, reason: "Unexpected public page; confirm whether to keep, redirect or retire." });
    }
    await db.transaction(async (tx) => {
      const [row] = await tx.insert(s.pages).values(values)
        .onConflictDoUpdate({ target: s.pages.legacyWpId, set: { ...values, legacyWpId: undefined } })
        .returning({ id: s.pages.id });
      if (!isTool) {
        const [route] = await tx.select().from(s.routes).where(eq(s.routes.path, path));
        if (route && !(route.kind === "page" && route.refId === row.id)) {
          report.exceptions.push({ type: "page", wpId: p.id, slug: path, issue: `path already owned by ${route.kind} ${route.refId ?? ""}` });
        } else if (!route) {
          await tx.insert(s.routes).values({ path, kind: "page", refId: row.id });
        }
      }
      await tx.insert(s.revisions).values({ entity: "page", entityId: row.id, source: "import", snapshot: values, note: `Imported from WordPress page ${p.id}` });
    });
    report.written.pages++;
  }

  return finish();
}

async function finish() {
  // reconciliation: what the database holds for each source type
  let destination: Record<string, unknown> = {};
  if (!DRY) {
    const q = async (table: typeof s.articles | typeof s.pages) =>
      (await db.select({ status: table.status, n: sql<number>`count(*)::int` }).from(table)
        .where(sql`${table.legacyWpId} is not null`).groupBy(table.status))
        .reduce((acc, r) => ({ ...acc, [r.status]: r.n }), {} as Record<string, number>);
    const count = async (table: typeof s.categories | typeof s.tags | typeof s.media | typeof s.authors) =>
      (await db.select({ n: sql<number>`count(*)::int` }).from(table).where(sql`${table.legacyWpId} is not null`))[0].n;
    destination = {
      articles: await q(s.articles), pages: await q(s.pages),
      categories: await count(s.categories), tags: await count(s.tags), media: await count(s.media), authors: await count(s.authors),
    };
  }
  const finishedAt = new Date();
  const full = { ...report, destination, finishedAt: finishedAt.toISOString() };
  const stamp = startedAt.toISOString().replace(/[:.]/g, "-");
  writeFileSync(join(OUT, `report-${stamp}.json`), JSON.stringify(full, null, 2));
  writeFileSync(join(OUT, "report-latest.json"), JSON.stringify(full, null, 2));

  const lines = [
    `# WordPress import report`,
    ``,
    `- Source: ${SOURCE}`,
    `- Mode: ${full.mode}`,
    `- Started: ${full.startedAt} · Finished: ${full.finishedAt}`,
    ``,
    `## Source counts`,
    "```json", JSON.stringify(full.sourceCounts, null, 2), "```",
    `## Destination counts (records with a WordPress ID)`,
    "```json", JSON.stringify(destination, null, 2), "```",
    `## Written this run`, "```json", JSON.stringify(full.written, null, 2), "```",
    `## Conflicts (${full.conflicts.length})`, ...full.conflicts.map((c) => `- ${c.type} ${c.wpId} \`${c.slug}\`: ${c.reason}`),
    `## Exceptions (${full.exceptions.length})`, ...full.exceptions.map((e) => `- ${e.type} ${e.wpId} \`${e.slug ?? ""}\`: ${e.issue}`),
    `## Unsupported structures stripped by the allowlist`,
    ...Object.entries(full.unsupported).map(([k, v]) => `- ${k}: ${v.length} item(s), e.g. ${[...new Set(v)].slice(0, 5).join(", ")}`),
    `## Editorial review queue`, ...full.reviewQueue.map((r) => `- ${r.type} ${r.wpId} \`${r.path}\`: ${r.reason}`),
    `## Source limits`, ...full.sourceLimits.map((l) => `- ${l}`),
  ];
  writeFileSync(join(OUT, "report-latest.md"), lines.join("\n") + "\n");
  console.log(`Written: ${JSON.stringify(full.written)}`);
  console.log(`Conflicts: ${full.conflicts.length} · Exceptions: ${full.exceptions.length} · Unsupported kinds: ${Object.keys(full.unsupported).length}`);
  console.log(`Report: ${join(OUT, "report-latest.md")}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());

