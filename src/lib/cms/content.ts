import "server-only";
import { and, asc, desc, eq, inArray, ne, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { env } from "@/lib/env";
import { htmlToText, sanitizeBody, slugify } from "@/lib/content/html";
import { TOOL_PATHS, normalizePath, validateRootSlug } from "@/lib/content/routes";
import { getSiteSettings } from "@/lib/content/settings";
import { faqsToText, parseFaqText } from "./faq";
import { checkJsonLd } from "./jsonld";
import { fromZonedInput, toZonedInput } from "./zoned";
import {
  MAX_RELATED,
  SCHEMA_TYPES,
  normalizeForm,
  type EditorForm,
  type EditorKind,
  type PublicState,
  type SaveResult,
} from "./editor-form";

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/** A user-facing problem with the form. Thrown inside save/publish and returned as { ok: false }. */
class FormError extends Error {
  constructor(
    message: string,
    public field?: keyof EditorForm,
  ) {
    super(message);
  }
}

const isToolPath = (path: string) => (TOOL_PATHS as readonly string[]).includes(path);

export function publicState(status: string, publishedAt: Date | null, hasDraft: boolean): PublicState {
  if (status !== "published") return "draft";
  if (publishedAt && publishedAt.getTime() > Date.now()) return "scheduled";
  return hasDraft ? "changes" : "published";
}

function schemaText(value: Record<string, unknown>[] | null): string {
  if (!value?.length) return "";
  return JSON.stringify(value.length === 1 ? value[0] : value, null, 2);
}

// ---------------------------------------------------------------- loading

export type EditorData = {
  kind: EditorKind;
  id: number | null;
  form: EditorForm;
  state: PublicState;
  path: string;
  hasDraft: boolean;
  draftSavedAt: string | null;
  updatedAt: string | null;
  publishedAt: string | null;
  /** Tool pages keep their fixed address and cannot be deleted. */
  lockedPath: boolean;
};

export async function loadArticleEditor(id: number): Promise<EditorData | null> {
  const [a] = await db.select().from(s.articles).where(eq(s.articles.id, id));
  if (!a) return null;
  const { editorialTimezone: tz } = await getSiteSettings();
  const [tags, authors, related] = await Promise.all([
    db.select({ id: s.articleTags.tagId }).from(s.articleTags).where(eq(s.articleTags.articleId, id)),
    db
      .select({ id: s.articleAuthors.authorId })
      .from(s.articleAuthors)
      .where(eq(s.articleAuthors.articleId, id))
      .orderBy(asc(s.articleAuthors.position)),
    db
      .select({ id: s.articleRelated.relatedId })
      .from(s.articleRelated)
      .where(eq(s.articleRelated.articleId, id))
      .orderBy(asc(s.articleRelated.position)),
  ]);
  const live: EditorForm = normalizeForm({
    title: a.title,
    slug: a.slug,
    bodyHtml: a.bodyHtml,
    seoTitle: a.seoTitle ?? "",
    seoDescription: a.seoDescription ?? "",
    noindex: a.noindex,
    faqText: faqsToText(a.faqs),
    schemaText: schemaText(a.customSchema),
    summary: a.excerpt ?? "",
    categoryId: a.primaryCategoryId,
    tagIds: tags.map((t) => t.id),
    newTags: [],
    authorIds: authors.map((x) => x.id),
    featuredMediaId: a.featuredMediaId,
    canonicalOverride: a.canonicalOverride ?? "",
    schemaType: (SCHEMA_TYPES as readonly string[]).includes(a.schemaType) ? a.schemaType : "Article",
    relatedIds: related.length ? related.map((r) => r.id) : null,
    publishAt: toZonedInput(a.publishedAt, tz),
    disclosure: a.disclosure ?? "",
  });
  return {
    kind: "article",
    id: a.id,
    form: a.draft ? normalizeForm(a.draft) : live,
    state: publicState(a.status, a.publishedAt, !!a.draft),
    path: `/${a.slug}/`,
    hasDraft: !!a.draft,
    draftSavedAt: a.draftSavedAt?.toISOString() ?? null,
    updatedAt: a.updatedAt.toISOString(),
    publishedAt: a.publishedAt?.toISOString() ?? null,
    lockedPath: false,
  };
}

export async function loadPageEditor(id: number): Promise<EditorData | null> {
  const [p] = await db.select().from(s.pages).where(eq(s.pages.id, id));
  if (!p) return null;
  const live = normalizeForm({
    title: p.title,
    slug: p.path.replace(/^\/|\/$/g, ""),
    bodyHtml: p.bodyHtml,
    seoTitle: p.seoTitle ?? "",
    seoDescription: p.seoDescription ?? "",
    noindex: p.noindex,
    faqText: faqsToText(p.faqs),
    schemaText: schemaText(p.customSchema),
  });
  return {
    kind: "page",
    id: p.id,
    form: p.draft ? normalizeForm(p.draft) : live,
    state: publicState(p.status, p.publishedAt, !!p.draft),
    path: p.path,
    hasDraft: !!p.draft,
    draftSavedAt: p.draftSavedAt?.toISOString() ?? null,
    updatedAt: p.updatedAt.toISOString(),
    publishedAt: p.publishedAt?.toISOString() ?? null,
    lockedPath: isToolPath(p.path),
  };
}

// ---------------------------------------------------------------- validation

type Checked = {
  form: EditorForm;
  path: string;
  faqs: { q: string; a: string }[];
  customSchema: Record<string, unknown>[] | null;
  publishAt: Date | null;
};

/**
 * Cleans and checks the form. `strict` (publishing) also requires valid FAQs, schema and
 * links; drafts may be saved half-finished, but always with a title and a usable address.
 */
async function check(kind: EditorKind, id: number | null, raw: EditorForm, strict: boolean, lockedPath: string | null): Promise<Checked> {
  const form = normalizeForm(raw);
  form.title = form.title.replace(/\s+/g, " ").trim();
  if (!form.title) throw new FormError("Add a title.", "title");
  if (form.title.length > 300) throw new FormError("The title is too long (300 characters at most).", "title");

  let path: string;
  if (lockedPath) {
    path = lockedPath;
  } else {
    form.slug = (form.slug.trim() ? form.slug.trim().toLowerCase() : slugify(form.title)).replace(/^\/+|\/+$/g, "");
    const slugError = validateRootSlug(form.slug);
    if (slugError) throw new FormError(`URL: ${slugError}`, "slug");
    path = normalizePath(`/${form.slug}/`);
  }

  const { faqs, problems } = parseFaqText(form.faqText);
  if (strict && problems.length) throw new FormError(`FAQs: ${problems[0]}`, "faqText");

  const schema = checkJsonLd(form.schemaText);
  if (strict && !schema.ok) throw new FormError(`Schema: ${schema.error}`, "schemaText");

  form.canonicalOverride = form.canonicalOverride.trim();
  if (strict && form.canonicalOverride && !/^https?:\/\/[^\s]+$/i.test(form.canonicalOverride)) {
    throw new FormError("Canonical URL must start with https://", "canonicalOverride");
  }
  if (form.relatedIds && form.relatedIds.length > MAX_RELATED) {
    throw new FormError(`Choose at most ${MAX_RELATED} related stories.`, "relatedIds");
  }
  if (form.relatedIds && id && form.relatedIds.includes(id)) throw new FormError("A story can't be related to itself.", "relatedIds");

  let publishAt: Date | null = null;
  if (kind === "article" && form.publishAt.trim()) {
    const { editorialTimezone } = await getSiteSettings();
    publishAt = fromZonedInput(form.publishAt, editorialTimezone);
    if (!publishAt) throw new FormError("Publish date is not a valid date and time.", "publishAt");
  }
  return { form, path, faqs, customSchema: schema.ok ? schema.value : null, publishAt };
}

/** The address must not belong to another article, page, tool or system route. */
async function assertPathFree(tx: Tx | typeof db, kind: EditorKind, id: number | null, path: string) {
  const [route] = await tx.select().from(s.routes).where(eq(s.routes.path, path));
  if (route && !(route.kind === kind && route.refId === id)) {
    throw new FormError(`The address ${path} is already used by ${route.kind === "article" ? "another article" : route.kind === "page" ? "a page" : "the website"}.`, "slug");
  }
  if (kind === "article") {
    const [other] = await tx
      .select({ id: s.articles.id, status: s.articles.status })
      .from(s.articles)
      .where(and(eq(s.articles.slug, path.slice(1, -1)), id ? ne(s.articles.id, id) : sql`true`));
    if (other) throw new FormError(`Another ${other.status === "published" ? "article" : "draft"} already uses the address ${path}.`, "slug");
    const [page] = await tx.select({ id: s.pages.id }).from(s.pages).where(eq(s.pages.path, path));
    if (page) throw new FormError(`A page already uses the address ${path}.`, "slug");
  } else {
    const [other] = await tx
      .select({ id: s.pages.id })
      .from(s.pages)
      .where(and(eq(s.pages.path, path), id ? ne(s.pages.id, id) : sql`true`));
    if (other) throw new FormError(`Another page already uses the address ${path}.`, "slug");
    const [article] = await tx.select({ id: s.articles.id }).from(s.articles).where(eq(s.articles.slug, path.slice(1, -1)));
    if (article) throw new FormError(`An article already uses the address ${path}.`, "slug");
  }
}

// ---------------------------------------------------------------- writing

async function ensureTags(tx: Tx, names: string[]): Promise<number[]> {
  const ids: number[] = [];
  for (const name of names.map((n) => n.replace(/\s+/g, " ").trim()).filter(Boolean)) {
    const slug = slugify(name);
    if (!slug) continue;
    await tx.insert(s.tags).values({ name, slug }).onConflictDoNothing();
    const [t] = await tx.select({ id: s.tags.id }).from(s.tags).where(eq(s.tags.slug, slug));
    if (t) ids.push(t.id);
  }
  return ids;
}

/** Writes the form into an article's live columns and relations. */
async function writeArticle(tx: Tx, id: number, c: Checked) {
  const f = c.form;
  const body = sanitizeBody(f.bodyHtml, { siteOrigin: env.SITE_URL });
  await tx
    .update(s.articles)
    .set({
      title: f.title,
      slug: c.path.slice(1, -1),
      excerpt: f.summary.trim() || null,
      bodyHtml: body,
      bodyText: htmlToText(body),
      primaryCategoryId: f.categoryId,
      featuredMediaId: f.featuredMediaId,
      seoTitle: f.seoTitle.trim() || null,
      seoDescription: f.seoDescription.trim() || null,
      canonicalOverride: f.canonicalOverride || null,
      noindex: f.noindex,
      schemaType: f.schemaType,
      disclosure: f.disclosure.trim() || null,
      faqs: c.faqs,
      customSchema: c.customSchema,
      draft: null,
      draftSavedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(s.articles.id, id));

  const tagIds = [...new Set([...f.tagIds, ...(await ensureTags(tx, f.newTags))])];
  await tx.delete(s.articleTags).where(eq(s.articleTags.articleId, id));
  if (tagIds.length) await tx.insert(s.articleTags).values(tagIds.map((tagId) => ({ articleId: id, tagId })));

  await tx.delete(s.articleCategories).where(eq(s.articleCategories.articleId, id));
  if (f.categoryId) await tx.insert(s.articleCategories).values({ articleId: id, categoryId: f.categoryId });

  await tx.delete(s.articleAuthors).where(eq(s.articleAuthors.articleId, id));
  const authorIds = [...new Set(f.authorIds)];
  if (authorIds.length) await tx.insert(s.articleAuthors).values(authorIds.map((authorId, position) => ({ articleId: id, authorId, position })));

  await tx.delete(s.articleRelated).where(eq(s.articleRelated.articleId, id));
  const relatedIds = [...new Set(f.relatedIds ?? [])].filter((r) => r !== id);
  if (relatedIds.length) await tx.insert(s.articleRelated).values(relatedIds.map((relatedId, position) => ({ articleId: id, relatedId, position })));
}

async function writePage(tx: Tx, id: number, c: Checked) {
  const f = c.form;
  await tx
    .update(s.pages)
    .set({
      title: f.title,
      path: c.path,
      bodyHtml: sanitizeBody(f.bodyHtml, { siteOrigin: env.SITE_URL }),
      seoTitle: f.seoTitle.trim() || null,
      seoDescription: f.seoDescription.trim() || null,
      noindex: f.noindex,
      faqs: c.faqs,
      customSchema: c.customSchema,
      draft: null,
      draftSavedAt: null,
      updatedAt: new Date(),
    })
    .where(eq(s.pages.id, id));
}

async function snapshot(tx: Tx, kind: EditorKind, id: number, form: EditorForm, note: string) {
  await tx.insert(s.revisions).values({ entity: kind, entityId: id, snapshot: { form }, source: "editor", note });
}

async function audit(tx: Tx, action: string, kind: EditorKind, id: number, detail?: Record<string, unknown>) {
  await tx.insert(s.auditLog).values({ action, entity: kind, entityId: String(id), detail: detail ?? null });
}

function fail(e: unknown): SaveResult {
  if (e instanceof FormError) return { ok: false, error: e.message, field: e.field };
  const code = (e as { code?: string })?.code;
  if (code === "23505") return { ok: false, error: "That address is already in use. Change the URL and try again.", field: "slug" };
  console.error("[cms] save failed", e);
  return { ok: false, error: "Saving failed because of a server error. Your changes are still in the editor; try again." };
}

async function currentRow(kind: EditorKind, id: number) {
  if (kind === "article") {
    const [a] = await db
      .select({ status: s.articles.status, publishedAt: s.articles.publishedAt, path: sql<string>`'/' || ${s.articles.slug} || '/'` })
      .from(s.articles)
      .where(eq(s.articles.id, id));
    return a ?? null;
  }
  const [p] = await db.select({ status: s.pages.status, publishedAt: s.pages.publishedAt, path: s.pages.path }).from(s.pages).where(eq(s.pages.id, id));
  return p ?? null;
}

/**
 * Save draft. New and unpublished items are written directly (they are not public). For an
 * item that is live, the edits are kept in its draft column and the public site keeps
 * showing the published version until the editor publishes.
 */
export async function saveDraft(kind: EditorKind, id: number | null, raw: EditorForm): Promise<SaveResult> {
  try {
    const row = id ? await currentRow(kind, id) : null;
    if (id && !row) return { ok: false, error: "This item no longer exists. It may have been deleted." };
    const locked = row && kind === "page" && isToolPath(row.path) ? row.path : null;
    const c = await check(kind, id, raw, false, locked);
    const now = new Date();

    if (row && row.status === "published") {
      const table = kind === "article" ? s.articles : s.pages;
      await db.update(table).set({ draft: c.form, draftSavedAt: now }).where(eq(table.id, id!));
      return { ok: true, id: id!, message: "Draft saved. The live version is unchanged until you publish.", savedAt: now.toISOString(), state: publicState(row.status, row.publishedAt, true), path: row.path };
    }

    const savedId = await db.transaction(async (tx) => {
      if (!locked) await assertPathFree(tx, kind, id, c.path);
      let target = id;
      if (kind === "article") {
        if (!target) [{ id: target }] = await tx.insert(s.articles).values({ title: c.form.title, slug: c.path.slice(1, -1), status: "draft" }).returning({ id: s.articles.id });
        await writeArticle(tx, target!, c);
      } else {
        if (!target) [{ id: target }] = await tx.insert(s.pages).values({ title: c.form.title, path: c.path, status: "draft" }).returning({ id: s.pages.id });
        await writePage(tx, target!, c);
      }
      await snapshot(tx, kind, target!, c.form, "Draft saved");
      return target!;
    });
    return { ok: true, id: savedId, message: "Draft saved. It is not on the public site.", savedAt: now.toISOString(), state: "draft", path: c.path };
  } catch (e) {
    return fail(e);
  }
}

/**
 * Publish (or update) an item: the form becomes the live version, the address is claimed
 * in the route registry, and a changed address of a live item redirects to the new one.
 * A publish date in the future schedules it: it appears on its own at that time.
 */
export async function publish(kind: EditorKind, id: number | null, raw: EditorForm): Promise<SaveResult> {
  try {
    const row = id ? await currentRow(kind, id) : null;
    if (id && !row) return { ok: false, error: "This item no longer exists. It may have been deleted." };
    const locked = row && kind === "page" && isToolPath(row.path) ? row.path : null;
    const c = await check(kind, id, raw, true, locked);
    if (kind === "article" && !c.form.bodyHtml.replace(/<[^>]+>/g, "").trim() && !/<(img|iframe)/i.test(c.form.bodyHtml)) {
      throw new FormError("The article has no text yet.", "bodyHtml");
    }
    const now = new Date();
    const wasLive = row?.status === "published";

    const result = await db.transaction(async (tx) => {
      if (!locked) await assertPathFree(tx, kind, id, c.path);
      let target = id;
      if (kind === "article") {
        if (!target) [{ id: target }] = await tx.insert(s.articles).values({ title: c.form.title, slug: c.path.slice(1, -1), status: "draft" }).returning({ id: s.articles.id });
        await writeArticle(tx, target!, c);
        const publishedAt = c.publishAt ?? (wasLive && row?.publishedAt ? row.publishedAt : now);
        await tx
          .update(s.articles)
          .set({
            status: "published",
            publishedAt,
            scheduledFor: publishedAt > now ? publishedAt : null,
            // A meaningful update to a story that was already out.
            ...(wasLive && row?.publishedAt && row.publishedAt <= now ? { editorialUpdatedAt: now } : {}),
          })
          .where(eq(s.articles.id, target!));
      } else {
        if (!target) [{ id: target }] = await tx.insert(s.pages).values({ title: c.form.title, path: c.path, status: "draft" }).returning({ id: s.pages.id });
        await writePage(tx, target!, c);
        await tx
          .update(s.pages)
          .set({ status: "published", publishedAt: wasLive && row?.publishedAt ? row.publishedAt : now, ...(wasLive ? { editorialUpdatedAt: now } : {}), needsOwnerReview: false })
          .where(eq(s.pages.id, target!));
      }

      if (!locked) {
        await tx.delete(s.routes).where(and(eq(s.routes.kind, kind), eq(s.routes.refId, target!)));
        await tx.insert(s.routes).values({ path: c.path, kind, refId: target! });
        // The new address must not be shadowed by an old redirect.
        await tx.delete(s.redirects).where(eq(s.redirects.source, c.path));
        if (wasLive && row && row.path !== c.path) {
          await tx
            .insert(s.redirects)
            .values({ source: row.path, destination: c.path, statusCode: 301, reason: "Address changed in the CMS" })
            .onConflictDoUpdate({ target: s.redirects.source, set: { destination: c.path, statusCode: 301, active: true } });
          // Point older redirects straight at the new address (no chains).
          await tx.update(s.redirects).set({ destination: c.path }).where(eq(s.redirects.destination, row.path));
        }
      }
      await snapshot(tx, kind, target!, c.form, wasLive ? "Published update" : "Published");
      await audit(tx, wasLive ? "update" : "publish", kind, target!, { path: c.path });
      return target!;
    });

    const scheduled = kind === "article" && c.publishAt && c.publishAt > now;
    const message = scheduled
      ? `Scheduled. It goes live on ${c.form.publishAt.replace("T", " at ")}.`
      : row && wasLive && row.path !== c.path
        ? `Published. The old address ${row.path} now redirects here.`
        : wasLive
          ? "Update published. The public site shows it now."
          : "Published. It is live on the public site.";
    return { ok: true, id: result, message, savedAt: now.toISOString(), state: scheduled ? "scheduled" : "published", path: c.path };
  } catch (e) {
    return fail(e);
  }
}

/** Takes a live item off the public site, keeping it in the CMS as a draft. */
export async function unpublish(kind: EditorKind, id: number): Promise<SaveResult> {
  const row = await currentRow(kind, id);
  if (!row) return { ok: false, error: "This item no longer exists." };
  if (kind === "page" && isToolPath(row.path)) return { ok: false, error: "Tool pages stay published; edit their text instead." };
  await db.transaction(async (tx) => {
    const table = kind === "article" ? s.articles : s.pages;
    await tx.update(table).set({ status: "draft", updatedAt: new Date() }).where(eq(table.id, id));
    await tx.delete(s.routes).where(and(eq(s.routes.kind, kind), eq(s.routes.refId, id)));
    await audit(tx, "unpublish", kind, id, { path: row.path });
  });
  return { ok: true, id, message: "Unpublished. It is no longer on the public site and is kept here as a draft.", savedAt: new Date().toISOString(), state: "draft", path: row.path };
}

/** Throws away unpublished changes to a live item. */
export async function discardDraft(kind: EditorKind, id: number): Promise<void> {
  const table = kind === "article" ? s.articles : s.pages;
  await db.update(table).set({ draft: null, draftSavedAt: null }).where(eq(table.id, id));
}

/**
 * Deletes an item: it leaves the public site at once and its address becomes free, so a
 * new entry can reuse it (the address stays unavailable until that entry is published).
 * A final snapshot is kept in the revision history.
 */
export async function remove(kind: EditorKind, id: number): Promise<{ ok: boolean; error?: string }> {
  const data = kind === "article" ? await loadArticleEditor(id) : await loadPageEditor(id);
  if (!data) return { ok: true };
  if (data.lockedPath) return { ok: false, error: "Tool pages can't be deleted." };
  await db.transaction(async (tx) => {
    await snapshot(tx, kind, id, data.form, `Deleted (was at ${data.path})`);
    await tx.delete(s.routes).where(and(eq(s.routes.kind, kind), eq(s.routes.refId, id)));
    if (kind === "article") await tx.delete(s.articles).where(eq(s.articles.id, id));
    else await tx.delete(s.pages).where(eq(s.pages.id, id));
    await audit(tx, "delete", kind, id, { path: data.path, title: data.form.title });
  });
  return { ok: true };
}

// ---------------------------------------------------------------- history

export type RevisionItem = { id: number; note: string | null; source: string; createdAt: string; restorable: boolean };

export async function listRevisions(kind: EditorKind, id: number): Promise<RevisionItem[]> {
  const rows = await db
    .select({ id: s.revisions.id, note: s.revisions.note, source: s.revisions.source, createdAt: s.revisions.createdAt, snapshot: s.revisions.snapshot })
    .from(s.revisions)
    .where(and(eq(s.revisions.entity, kind), eq(s.revisions.entityId, id)))
    .orderBy(desc(s.revisions.createdAt), desc(s.revisions.id))
    .limit(30);
  return rows.map((r) => ({
    id: r.id,
    note: r.note,
    source: r.source,
    createdAt: r.createdAt.toISOString(),
    restorable: !!(r.snapshot as { form?: unknown })?.form,
  }));
}

/** Loads an old version into the editor (as unsaved changes); nothing is published. */
export async function revisionForm(kind: EditorKind, id: number, revisionId: number): Promise<EditorForm | null> {
  const [r] = await db
    .select({ snapshot: s.revisions.snapshot })
    .from(s.revisions)
    .where(and(eq(s.revisions.id, revisionId), eq(s.revisions.entity, kind), eq(s.revisions.entityId, id)));
  const form = (r?.snapshot as { form?: unknown })?.form;
  return form ? normalizeForm(form) : null;
}

// ---------------------------------------------------------------- pickers

export type ArticleOption = { id: number; title: string; slug: string; image: string | null; state: PublicState };

/** Search by title or URL slug, for the related-stories and homepage pickers. */
export async function searchArticleOptions(q: string, opts: { excludeId?: number; publishedOnly?: boolean; limit?: number } = {}): Promise<ArticleOption[]> {
  const term = q.trim().toLowerCase();
  const like = `%${term.replace(/[%_\\]/g, (m) => "\\" + m)}%`;
  const rows = await db
    .select({ id: s.articles.id, title: s.articles.title, slug: s.articles.slug, status: s.articles.status, publishedAt: s.articles.publishedAt, image: s.media.url, hasDraft: sql<boolean>`${s.articles.draft} is not null` })
    .from(s.articles)
    .leftJoin(s.media, eq(s.media.id, s.articles.featuredMediaId))
    .where(
      and(
        term ? sql`(lower(${s.articles.title}) like ${like} or ${s.articles.slug} like ${like})` : sql`true`,
        opts.excludeId ? ne(s.articles.id, opts.excludeId) : sql`true`,
        opts.publishedOnly ? eq(s.articles.status, "published") : sql`true`,
      ),
    )
    .orderBy(desc(s.articles.publishedAt), desc(s.articles.id))
    .limit(opts.limit ?? 12);
  return rows.map((r) => ({ id: r.id, title: r.title, slug: r.slug, image: r.image, state: publicState(r.status, r.publishedAt, r.hasDraft) }));
}

export async function articleOptionsByIds(ids: number[]): Promise<ArticleOption[]> {
  if (!ids.length) return [];
  const rows = await db
    .select({ id: s.articles.id, title: s.articles.title, slug: s.articles.slug, status: s.articles.status, publishedAt: s.articles.publishedAt, image: s.media.url, hasDraft: sql<boolean>`${s.articles.draft} is not null` })
    .from(s.articles)
    .leftJoin(s.media, eq(s.media.id, s.articles.featuredMediaId))
    .where(inArray(s.articles.id, ids));
  const byId = new Map(rows.map((r) => [r.id, { id: r.id, title: r.title, slug: r.slug, image: r.image, state: publicState(r.status, r.publishedAt, r.hasDraft) }]));
  return ids.map((i) => byId.get(i)).filter((x): x is ArticleOption => !!x);
}
