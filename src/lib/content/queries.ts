import "server-only";
import { and, desc, eq, inArray, lte, notInArray, sql, type SQL } from "drizzle-orm";
import { db, schema as s } from "@/db";

/**
 * The single definition of "publicly visible". Every public query goes through it,
 * so drafts, scheduled and withdrawn items cannot leak through one surface while
 * being hidden on another (roadmap A10, A15).
 */
export function isPublic(): SQL {
  return and(eq(s.articles.status, "published"), lte(s.articles.publishedAt, sql`now()`))!;
}

export type StoryCard = {
  id: number;
  slug: string;
  title: string;
  excerpt: string | null;
  publishedAt: Date;
  category: { name: string; slug: string } | null;
  authorName: string | null;
  readingMinutes: number;
  image: { url: string; alt: string; width: number | null; height: number | null } | null;
};

const WORDS_PER_MINUTE = 225;

const cardColumns = {
  id: s.articles.id,
  slug: s.articles.slug,
  title: s.articles.title,
  excerpt: s.articles.excerpt,
  publishedAt: s.articles.publishedAt,
  categoryName: s.categories.name,
  categorySlug: s.categories.slug,
  words: sql<number>`coalesce(array_length(regexp_split_to_array(nullif(${s.articles.bodyText}, ''), '\\s+'), 1), 0)`,
  mediaUrl: s.media.url,
  mediaLegacyUrl: s.media.legacyUrl,
  mediaAlt: s.media.alt,
  mediaWidth: s.media.width,
  mediaHeight: s.media.height,
  authorName: sql<string | null>`(
    select ${s.authors.name} from ${s.articleAuthors}
    join ${s.authors} on ${s.authors.id} = ${s.articleAuthors.authorId}
    where ${s.articleAuthors.articleId} = ${s.articles.id}
    order by ${s.articleAuthors.position} limit 1)`,
};

type CardRow = {
  id: number; slug: string; title: string; excerpt: string | null; publishedAt: Date | null;
  categoryName: string | null; categorySlug: string | null; words: number;
  mediaUrl: string | null; mediaLegacyUrl: string | null; mediaAlt: string | null; mediaWidth: number | null; mediaHeight: number | null;
  authorName: string | null;
};

/**
 * Durable storage URL when the file has been migrated; until then the file still
 * lives on the current WordPress site, so its original upload URL is used.
 */
function imageFrom(r: CardRow): StoryCard["image"] {
  const url = r.mediaUrl ?? r.mediaLegacyUrl;
  return url ? { url, alt: r.mediaAlt ?? "", width: r.mediaWidth, height: r.mediaHeight } : null;
}

function toCard(r: CardRow): StoryCard {
  return {
    id: r.id,
    slug: r.slug,
    title: r.title,
    excerpt: r.excerpt,
    publishedAt: r.publishedAt!,
    category: r.categoryName && r.categorySlug ? { name: r.categoryName, slug: r.categorySlug } : null,
    authorName: r.authorName,
    readingMinutes: Math.max(1, Math.round(Number(r.words) / WORDS_PER_MINUTE)),
    image: imageFrom(r),
  };
}

function cardQuery() {
  return db
    .select(cardColumns)
    .from(s.articles)
    .leftJoin(s.categories, eq(s.categories.id, s.articles.primaryCategoryId))
    .leftJoin(s.media, eq(s.media.id, s.articles.featuredMediaId));
}

/** Latest: original publication time descending, then id as a stable tie-breaker (A17). */
export async function getLatest(opts: { limit: number; offset?: number; excludeIds?: number[]; categoryId?: number }) {
  const conds = [isPublic()];
  if (opts.excludeIds?.length) conds.push(notInArray(s.articles.id, opts.excludeIds));
  if (opts.categoryId) conds.push(eq(s.articles.primaryCategoryId, opts.categoryId));
  const rows = await cardQuery()
    .where(and(...conds))
    .orderBy(desc(s.articles.publishedAt), desc(s.articles.id))
    .limit(opts.limit)
    .offset(opts.offset ?? 0);
  return rows.map(toCard);
}

/** Number of public stories, optionally in one primary category. Used for pagination. */
export async function countPublic(opts: { categoryId?: number } = {}): Promise<number> {
  const conds = [isPublic()];
  if (opts.categoryId) conds.push(eq(s.articles.primaryCategoryId, opts.categoryId));
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(s.articles).where(and(...conds));
  return n;
}

/** Cards for an editor-ordered list of ids. Ineligible ids are skipped, order is kept. */
export async function getCardsByIds(ids: number[]): Promise<StoryCard[]> {
  if (!ids.length) return [];
  const rows = await cardQuery().where(and(isPublic(), inArray(s.articles.id, ids)));
  const byId = new Map(rows.map((r) => [r.id, toCard(r)]));
  return ids.map((id) => byId.get(id)).filter((c): c is StoryCard => !!c);
}

export async function getCategoryBySlug(slug: string) {
  const [row] = await db.select().from(s.categories).where(eq(s.categories.slug, slug));
  return row ?? null;
}

/** Categories that have at least one public article, with counts, largest first. */
export async function getActiveCategories() {
  return db
    .select({
      id: s.categories.id,
      name: s.categories.name,
      slug: s.categories.slug,
      description: s.categories.description,
      count: sql<number>`count(${s.articles.id})::int`,
    })
    .from(s.categories)
    .innerJoin(s.articles, and(eq(s.articles.primaryCategoryId, s.categories.id), isPublic()))
    .groupBy(s.categories.id)
    .orderBy(desc(sql`count(${s.articles.id})`), s.categories.displayOrder);
}

/** Newest public story with an image in each category: used as the topic tile picture. */
export async function getCategoryCovers(categoryIds: number[]) {
  if (!categoryIds.length) return new Map<number, StoryCard["image"]>();
  const rows = await db.execute<{ category_id: number; url: string | null; alt: string | null }>(sql`
    select distinct on (a.primary_category_id) a.primary_category_id as category_id,
           coalesce(m.url, m.legacy_url) as url, m.alt
    from ${s.articles} a
    join ${s.media} m on m.id = a.featured_media_id
    where a.status = 'published' and a.published_at <= now()
      and a.primary_category_id in (${sql.join(categoryIds.map((id) => sql`${id}`), sql`, `)})
      and coalesce(m.url, m.legacy_url) is not null
    order by a.primary_category_id, a.published_at desc, a.id desc`);
  return new Map(
    rows.rows.map((r) => [r.category_id, r.url ? { url: r.url, alt: r.alt ?? "", width: null, height: null } : null]),
  );
}

/**
 * Full-text search over public stories. Title matches weigh most (A), then the
 * excerpt (B), then body text (C). Shared by the quick-search dialog and /search/.
 */
export async function searchStories(query: string, opts: { limit: number; offset?: number }) {
  const q = query.trim().slice(0, 200);
  if (!q) return { total: 0, results: [] as StoryCard[] };
  const tsq = sql`websearch_to_tsquery('english', ${q})`;
  const where = and(isPublic(), sql`${s.articles.searchVector} @@ ${tsq}`);
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(s.articles).where(where);
  const rows = await cardQuery()
    .where(where)
    .orderBy(desc(sql`ts_rank_cd(${s.articles.searchVector}, ${tsq})`), desc(s.articles.publishedAt), desc(s.articles.id))
    .limit(opts.limit)
    .offset(opts.offset ?? 0);
  return { total, results: rows.map(toCard) };
}
