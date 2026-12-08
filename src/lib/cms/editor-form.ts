/**
 * The editor's form state for articles and pages. Drafts are stored as this shape
 * (articles.draft / pages.draft), so a saved draft reopens exactly as it was left.
 * Pages ignore the article-only fields.
 */
export type EditorKind = "article" | "page";

export const SCHEMA_TYPES = ["Article", "BlogPosting", "NewsArticle"] as const;
export type SchemaType = (typeof SCHEMA_TYPES)[number];

/** The article page shows three related stories, so editors pick up to three. */
export const MAX_RELATED = 3;

export type EditorForm = {
  title: string;
  slug: string;
  bodyHtml: string;
  seoTitle: string;
  seoDescription: string;
  noindex: boolean;
  /** FAQ paste text (question line, answer underneath, blank line between pairs). */
  faqText: string;
  /** JSON-LD typed into the Schema tab; validated before publishing. */
  schemaText: string;

  // Article-only
  summary: string;
  categoryId: number | null;
  tagIds: number[];
  /** Tags typed in the editor that don't exist yet; created when the article is saved. */
  newTags: string[];
  authorIds: number[];
  featuredMediaId: number | null;
  canonicalOverride: string;
  schemaType: SchemaType;
  /** Null = automatic (same category, then newest). */
  relatedIds: number[] | null;
  /** "YYYY-MM-DDTHH:mm" in the editorial time zone; empty = now when published. */
  publishAt: string;
  disclosure: string;
};

export const emptyForm = (): EditorForm => ({
  title: "",
  slug: "",
  bodyHtml: "",
  seoTitle: "",
  seoDescription: "",
  noindex: false,
  faqText: "",
  schemaText: "",
  summary: "",
  categoryId: null,
  tagIds: [],
  newTags: [],
  authorIds: [],
  featuredMediaId: null,
  canonicalOverride: "",
  schemaType: "Article",
  relatedIds: null,
  publishAt: "",
  disclosure: "",
});

/** Fills gaps in a stored draft (older drafts may lack newer fields). */
export function normalizeForm(raw: unknown): EditorForm {
  const base = emptyForm();
  if (!raw || typeof raw !== "object") return base;
  const r = raw as Partial<EditorForm>;
  return { ...base, ...r, relatedIds: r.relatedIds === undefined ? base.relatedIds : r.relatedIds };
}

/** How an item stands on the public site, shown as a badge in lists and the editor. */
export type PublicState = "draft" | "published" | "scheduled" | "changes";

export type SaveResult =
  | { ok: true; id: number; message: string; savedAt: string; state: PublicState; path: string }
  | { ok: false; error: string; field?: keyof EditorForm };

/** Browser-safe slug maker for the URL field (the server re-checks every slug). */
export function slugFromTitle(title: string): string {
  return title
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/['’]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 90)
    .replace(/-+$/g, "");
}

/** Which editor tab holds each field, so an error can open the right tab. */
export const FIELD_TAB: Partial<Record<keyof EditorForm, string>> = {
  title: "content",
  slug: "content",
  bodyHtml: "content",
  summary: "content",
  categoryId: "details",
  tagIds: "details",
  newTags: "details",
  authorIds: "details",
  featuredMediaId: "details",
  publishAt: "details",
  disclosure: "details",
  schemaType: "details",
  faqText: "faqs",
  seoTitle: "seo",
  seoDescription: "seo",
  noindex: "seo",
  canonicalOverride: "seo",
  schemaText: "schema",
  relatedIds: "related",
};
