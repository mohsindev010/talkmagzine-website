import "server-only";
import { and, asc, count, desc, eq, ilike, isNotNull, or, sql, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { publicState } from "./content";
import type { PublicState } from "./editor-form";

export const PER_PAGE = 30;

const a = s.articles;
const stateSql: Record<Exclude<PublicState, never>, SQL> = {
  draft: sql`${a.status} <> 'published'`,
  published: sql`${a.status} = 'published' and ${a.publishedAt} <= now() and ${a.draft} is null`,
  scheduled: sql`${a.status} = 'published' and ${a.publishedAt} > now()`,
  changes: sql`${a.status} = 'published' and ${a.publishedAt} <= now() and ${a.draft} is not null`,
};

export type ArticleRow = {
  id: number;
  title: string;
  slug: string;
  state: PublicState;
  category: string | null;
  publishedAt: Date | null;
  updatedAt: Date;
};

export async function listArticles(opts: { q?: string; state?: string; category?: number; page?: number }) {
  const page = Math.max(1, opts.page ?? 1);
  const q = opts.q?.trim();
  const where = and(
    q ? or(ilike(a.title, `%${q}%`), ilike(a.slug, `%${q}%`)) : undefined,
    opts.state && opts.state in stateSql ? stateSql[opts.state as PublicState] : undefined,
    opts.category ? eq(a.primaryCategoryId, opts.category) : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db
      .select({
        id: a.id,
        title: sql<string>`coalesce(${a.draft}->>'title', ${a.title})`,
        slug: a.slug,
        status: a.status,
        publishedAt: a.publishedAt,
        hasDraft: sql<boolean>`${a.draft} is not null`,
        updatedAt: sql<Date>`greatest(${a.updatedAt}, coalesce(${a.draftSavedAt}, ${a.updatedAt}))`.mapWith(a.updatedAt),
        category: s.categories.name,
      })
      .from(a)
      .leftJoin(s.categories, eq(s.categories.id, a.primaryCategoryId))
      .where(where)
      // Newest first: anything added in the CMS goes on top in the order it was created;
      // imported WordPress articles follow by their original publication date.
      .orderBy(desc(sql`case when ${a.legacyWpId} is null then ${a.createdAt} else coalesce(${a.publishedAt}, ${a.createdAt}) end`), desc(a.id))
      .limit(PER_PAGE)
      .offset((page - 1) * PER_PAGE),
    db.select({ total: count() }).from(a).where(where),
  ]);
  return {
    rows: rows.map<ArticleRow>((r) => ({ id: r.id, title: r.title, slug: r.slug, state: publicState(r.status, r.publishedAt, r.hasDraft), category: r.category, publishedAt: r.publishedAt, updatedAt: r.updatedAt })),
    total,
    page,
    pages: Math.max(1, Math.ceil(total / PER_PAGE)),
  };
}

export async function listPages() {
  const rows = await db
    .select({ id: s.pages.id, title: s.pages.title, path: s.pages.path, status: s.pages.status, publishedAt: s.pages.publishedAt, hasDraft: sql<boolean>`${s.pages.draft} is not null`, updatedAt: s.pages.updatedAt, needsOwnerReview: s.pages.needsOwnerReview })
    .from(s.pages)
    // Newest first, as for articles.
    .orderBy(desc(sql`case when ${s.pages.legacyWpId} is null then ${s.pages.createdAt} else coalesce(${s.pages.publishedAt}, ${s.pages.createdAt}) end`), desc(s.pages.id));
  return rows.map((r) => ({ ...r, state: publicState(r.status, r.publishedAt, r.hasDraft) }));
}

export async function overview() {
  const [[counts], drafts, [pages], [media]] = await Promise.all([
    db
      .select({
        published: sql<number>`count(*) filter (where ${stateSql.published} or ${stateSql.changes})`.mapWith(Number),
        drafts: sql<number>`count(*) filter (where ${stateSql.draft})`.mapWith(Number),
        scheduled: sql<number>`count(*) filter (where ${stateSql.scheduled})`.mapWith(Number),
        changes: sql<number>`count(*) filter (where ${stateSql.changes})`.mapWith(Number),
      })
      .from(a),
    db
      .select({ id: a.id, title: sql<string>`coalesce(${a.draft}->>'title', ${a.title})`, status: a.status, publishedAt: a.publishedAt, hasDraft: sql<boolean>`${a.draft} is not null`, at: sql<Date>`coalesce(${a.draftSavedAt}, ${a.updatedAt})`.mapWith(a.updatedAt) })
      .from(a)
      .where(or(sql`${a.status} <> 'published'`, isNotNull(a.draft), sql`${a.publishedAt} > now()`))
      .orderBy(desc(sql`coalesce(${a.draftSavedAt}, ${a.updatedAt})`))
      .limit(8),
    db.select({ n: count() }).from(s.pages),
    db.select({ n: count() }).from(s.media),
  ]);
  return {
    counts: { ...counts, pages: pages.n, media: media.n },
    drafts: drafts.map((d) => ({ ...d, state: publicState(d.status, d.publishedAt, d.hasDraft) })),
  };
}

export async function editorOptions() {
  const [categories, tags, authors] = await Promise.all([
    db.select({ id: s.categories.id, name: s.categories.name }).from(s.categories).orderBy(asc(s.categories.name)),
    db.select({ id: s.tags.id, name: s.tags.name }).from(s.tags).orderBy(asc(s.tags.name)),
    db.select({ id: s.authors.id, name: s.authors.name }).from(s.authors).orderBy(asc(s.authors.name)),
  ]);
  return { categories, tags, authors };
}
