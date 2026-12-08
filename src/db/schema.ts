/**
 * TalkTrend CMS schema. One authoritative record per piece of content:
 * cards, article pages, search, feeds and metadata all derive from these tables.
 *
 * Date fields are deliberately separate (roadmap F07 / §8):
 *  - publishedAt        original publication instant (never changed by import or save)
 *  - editorialUpdatedAt meaningful editorial update, set by an editor on purpose
 *  - reviewedAt         last fact/editorial review
 *  - importedAt         when the migration importer last wrote the record
 *  - createdAt/updatedAt database bookkeeping
 */
import { sql, type SQL } from "drizzle-orm";
import {
  pgTable,
  pgEnum,
  serial,
  integer,
  text,
  boolean,
  timestamp,
  jsonb,
  date,
  numeric,
  primaryKey,
  uniqueIndex,
  index,
  customType,
  check,
} from "drizzle-orm/pg-core";

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });
const bytea = customType<{ data: Buffer; driverData: Buffer }>({ dataType: () => "bytea" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });

// ---------- enums ----------
export const roleEnum = pgEnum("staff_role", ["admin", "editor", "author", "reviewer"]);
export const workflowEnum = pgEnum("workflow_state", [
  "draft",
  "in_review",
  "changes_requested",
  "approved",
  "scheduled",
  "published",
  "withdrawn",
]);
export const migrationDispositionEnum = pgEnum("migration_disposition", [
  "retain",
  "refresh",
  "needs_fact_check",
  "merge",
  "retire",
]);
export const routeKindEnum = pgEnum("route_kind", ["article", "page", "system", "tool"]);
export const submissionTypeEnum = pgEnum("submission_type", [
  "contact",
  "correction",
  "contribution",
  "advertising",
]);
export const submissionStatusEnum = pgEnum("submission_status", [
  "new",
  "in_progress",
  "resolved",
  "spam",
]);
export const jobStatusEnum = pgEnum("job_status", ["pending", "running", "done", "failed"]);
export const datePrecisionEnum = pgEnum("date_precision", ["day", "month", "year", "unknown"]);

// ---------- staff accounts (private) ----------
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: text("email").notNull().unique(),
  name: text("name").notNull(),
  passwordHash: text("password_hash"),
  role: roleEnum("role").notNull().default("author"),
  authorId: integer("author_id").references(() => authors.id, { onDelete: "set null" }),
  active: boolean("active").notNull().default(true),
  lastLoginAt: ts("last_login_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const sessions = pgTable(
  "sessions",
  {
    id: text("id").primaryKey(), // SHA-256 of the session token; the raw token only lives in the cookie
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: ts("expires_at").notNull(),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("sessions_user_idx").on(t.userId)],
);

/** Single-use tokens for invitations and password resets (stored hashed). */
export const accountTokens = pgTable("account_tokens", {
  id: text("id").primaryKey(),
  userId: integer("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  purpose: text("purpose").notNull(), // invite | reset
  expiresAt: ts("expires_at").notNull(),
  usedAt: ts("used_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const auditLog = pgTable("audit_log", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
  action: text("action").notNull(),
  entity: text("entity").notNull(),
  entityId: text("entity_id"),
  detail: jsonb("detail"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------- public identities & taxonomy ----------
export const authors = pgTable("authors", {
  id: serial("id").primaryKey(),
  legacyWpId: integer("legacy_wp_id").unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  bio: text("bio"),
  expertise: text("expertise"),
  editorialRole: text("editorial_role"),
  portraitId: integer("portrait_id").references(() => media.id, { onDelete: "set null" }),
  links: jsonb("links").$type<{ label: string; url: string }[]>().notNull().default([]),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  legacyWpId: integer("legacy_wp_id").unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  parentId: integer("parent_id"),
  displayOrder: integer("display_order").notNull().default(0),
  showInNav: boolean("show_in_nav").notNull().default(false),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  indexable: boolean("indexable").notNull().default(true),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const tags = pgTable("tags", {
  id: serial("id").primaryKey(),
  legacyWpId: integer("legacy_wp_id").unique(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  description: text("description"),
  aliases: jsonb("aliases").$type<string[]>().notNull().default([]),
  indexable: boolean("indexable").notNull().default(false),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const media = pgTable("media", {
  id: serial("id").primaryKey(),
  legacyWpId: integer("legacy_wp_id").unique(),
  legacyUrl: text("legacy_url"),
  url: text("url"), // durable storage URL; null until the file has been migrated/uploaded
  filename: text("filename"),
  mimeType: text("mime_type"),
  width: integer("width"),
  height: integer("height"),
  alt: text("alt").notNull().default(""),
  caption: text("caption"),
  credit: text("credit"),
  rightsNotes: text("rights_notes"),
  focalX: numeric("focal_x"),
  focalY: numeric("focal_y"),
  checksum: text("checksum"),
  /** Bytes in a file under public/ (imported media), e.g. /media/blog/x.jpg. Null for CMS uploads, whose bytes are in media_blobs. */
  storagePath: text("storage_path"),
  byteSize: integer("byte_size"),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Bytes of files uploaded through the CMS, kept in the database so every environment can serve them. */
export const mediaBlobs = pgTable("media_blobs", {
  mediaId: integer("media_id")
    .primaryKey()
    .references(() => media.id, { onDelete: "cascade" }),
  data: bytea("data").notNull(),
});

/**
 * Every /uploads/ address a file has had. Renaming adds a path and keeps the old ones
 * working; deleting the file removes all of them.
 */
export const mediaPaths = pgTable(
  "media_paths",
  {
    path: text("path").primaryKey(),
    mediaId: integer("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("media_paths_media_idx").on(t.mediaId)],
);

// ---------- content ----------
/** A question and answer shown under an article or page and published as FAQPage JSON-LD. */
export type Faq = { q: string; a: string };

/**
 * CMS editorial extras shared by articles and pages.
 *  - draft: unpublished edits to an item that is already live. The live columns keep
 *    serving the public site until the editor publishes. Null when there are none.
 *  - faqs / customSchema: published with the item.
 */
const editorialExtras = () => ({
  draft: jsonb("draft").$type<Record<string, unknown>>(),
  draftSavedAt: ts("draft_saved_at"),
  faqs: jsonb("faqs").$type<Faq[]>().notNull().default([]),
  customSchema: jsonb("custom_schema").$type<Record<string, unknown>[]>(),
});
export const articles = pgTable(
  "articles",
  {
    id: serial("id").primaryKey(),
    legacyWpId: integer("legacy_wp_id").unique(),
    legacyUrl: text("legacy_url"),
    title: text("title").notNull(),
    slug: text("slug").notNull().unique(),
    excerpt: text("excerpt"),
    bodyHtml: text("body_html").notNull().default(""),
    bodyText: text("body_text").notNull().default(""), // derived plain text for search and reading time
    status: workflowEnum("status").notNull().default("draft"),
    primaryCategoryId: integer("primary_category_id").references(() => categories.id, {
      onDelete: "set null",
    }),
    featuredMediaId: integer("featured_media_id").references(() => media.id, {
      onDelete: "set null",
    }),
    imageFree: boolean("image_free").notNull().default(false),
    publishedAt: ts("published_at"),
    scheduledFor: ts("scheduled_for"),
    editorialUpdatedAt: ts("editorial_updated_at"),
    reviewedAt: ts("reviewed_at"),
    importedAt: ts("imported_at"),
    importHash: text("import_hash"), // fingerprint of the transformed source; unchanged sources are skipped
    seoTitle: text("seo_title"),
    seoDescription: text("seo_description"),
    canonicalOverride: text("canonical_override"),
    noindex: boolean("noindex").notNull().default(false),
    schemaType: text("schema_type").notNull().default("Article"), // Article | BlogPosting | NewsArticle
    sources: jsonb("sources").$type<{ label: string; url?: string }[]>().notNull().default([]),
    disclosure: text("disclosure"),
    migrationDisposition: migrationDispositionEnum("migration_disposition"),
    migrationNotes: text("migration_notes"),
    lockedBy: integer("locked_by").references(() => users.id, { onDelete: "set null" }),
    ...editorialExtras(),
    createdAt: ts("created_at").notNull().defaultNow(),
    updatedAt: ts("updated_at").notNull().defaultNow(),
    searchVector: tsvector("search_vector").generatedAlwaysAs(
      (): SQL =>
        sql`setweight(to_tsvector('english', coalesce(${articles.title}, '')), 'A') || setweight(to_tsvector('english', coalesce(${articles.excerpt}, '')), 'B') || setweight(to_tsvector('english', coalesce(${articles.bodyText}, '')), 'C')`,
    ),
  },
  (t) => [
    index("articles_status_published_idx").on(t.status, t.publishedAt),
    index("articles_category_idx").on(t.primaryCategoryId),
    index("articles_search_idx").using("gin", t.searchVector),
  ],
);

export const articleAuthors = pgTable(
  "article_authors",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    authorId: integer("author_id")
      .notNull()
      .references(() => authors.id, { onDelete: "restrict" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.authorId] })],
);

export const articleCategories = pgTable(
  "article_categories",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    categoryId: integer("category_id")
      .notNull()
      .references(() => categories.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.categoryId] })],
);

export const articleTags = pgTable(
  "article_tags",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    tagId: integer("tag_id")
      .notNull()
      .references(() => tags.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.tagId] })],
);

export const articleRelated = pgTable(
  "article_related",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    relatedId: integer("related_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    position: integer("position").notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.relatedId] })],
);

export const articlePeople = pgTable(
  "article_people",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    personId: integer("person_id")
      .notNull()
      .references(() => people.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.personId] })],
);

/** Revision trail: a snapshot is written on every editorial save and every import write. */
export const revisions = pgTable(
  "revisions",
  {
    id: serial("id").primaryKey(),
    entity: text("entity").notNull(), // article | page
    entityId: integer("entity_id").notNull(),
    snapshot: jsonb("snapshot").notNull(),
    source: text("source").notNull().default("editor"), // editor | import | system
    note: text("note"),
    userId: integer("user_id").references(() => users.id, { onDelete: "set null" }),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [index("revisions_entity_idx").on(t.entity, t.entityId)],
);

export const pages = pgTable("pages", {
  id: serial("id").primaryKey(),
  legacyWpId: integer("legacy_wp_id").unique(),
  title: text("title").notNull(),
  path: text("path").notNull().unique(), // normalized, e.g. /about-us/
  pageType: text("page_type").notNull().default("standard"), // standard | policy | contact | contribute
  bodyHtml: text("body_html").notNull().default(""),
  status: workflowEnum("status").notNull().default("draft"),
  publishedAt: ts("published_at"),
  editorialUpdatedAt: ts("editorial_updated_at"),
  importedAt: ts("imported_at"),
  importHash: text("import_hash"),
  seoTitle: text("seo_title"),
  seoDescription: text("seo_description"),
  noindex: boolean("noindex").notNull().default(false),
  needsOwnerReview: boolean("needs_owner_review").notNull().default(false),
  ...editorialExtras(),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/**
 * Route registry: every public root-level path has exactly one owner.
 * The primary key makes article/page/tool/system collisions impossible (roadmap A06).
 */
export const routes = pgTable("routes", {
  path: text("path").primaryKey(),
  kind: routeKindEnum("kind").notNull(),
  refId: integer("ref_id"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

export const redirects = pgTable(
  "redirects",
  {
    id: serial("id").primaryKey(),
    source: text("source").notNull().unique(),
    destination: text("destination").notNull(),
    statusCode: integer("status_code").notNull().default(301),
    reason: text("reason"),
    active: boolean("active").notNull().default(true),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [check("redirect_status_ck", sql`${t.statusCode} in (301, 302, 307, 308, 410)`)],
);

// ---------- tools data ----------
export const people = pgTable("people", {
  id: serial("id").primaryKey(),
  name: text("name").notNull(),
  slug: text("slug").notNull().unique(),
  aliases: jsonb("aliases").$type<string[]>().notNull().default([]),
  description: text("description"), // short identity line used for disambiguation
  birthDate: date("birth_date", { mode: "string" }),
  birthDatePrecision: datePrecisionEnum("birth_date_precision").notNull().default("unknown"),
  deathDate: date("death_date", { mode: "string" }),
  sources: jsonb("sources").$type<{ label: string; url?: string }[]>().notNull().default([]),
  reviewedAt: ts("reviewed_at"),
  imageId: integer("image_id").references(() => media.id, { onDelete: "set null" }),
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

/** Amounts are stored as whole units of `currency` (e.g. 165000000 = 165 million USD). */
export const netWorthEstimates = pgTable("net_worth_estimates", {
  id: serial("id").primaryKey(),
  personId: integer("person_id")
    .notNull()
    .references(() => people.id, { onDelete: "cascade" }),
  amountLow: numeric("amount_low"),
  amountHigh: numeric("amount_high"),
  currency: text("currency").notNull().default("USD"),
  asOf: date("as_of", { mode: "string" }),
  sourceLabel: text("source_label").notNull(),
  sourceUrl: text("source_url"),
  methodNotes: text("method_notes"),
  uncertainty: text("uncertainty"),
  reviewedAt: ts("reviewed_at"),
  createdAt: ts("created_at").notNull().defaultNow(),
});

// ---------- reader input ----------
export const submissions = pgTable("submissions", {
  id: serial("id").primaryKey(),
  type: submissionTypeEnum("type").notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  message: text("message").notNull(),
  relatedArticleId: integer("related_article_id").references(() => articles.id, {
    onDelete: "set null",
  }),
  pitchLinks: text("pitch_links"),
  status: submissionStatusEnum("status").notNull().default("new"),
  assignedTo: integer("assigned_to").references(() => users.id, { onDelete: "set null" }),
  resolutionNotes: text("resolution_notes"),
  notificationState: text("notification_state").notNull().default("pending"), // pending | sent | failed | not_configured
  createdAt: ts("created_at").notNull().defaultNow(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
});

export const articleMetrics = pgTable(
  "article_metrics",
  {
    articleId: integer("article_id")
      .notNull()
      .references(() => articles.id, { onDelete: "cascade" }),
    day: date("day", { mode: "string" }).notNull(),
    qualifiedViews: integer("qualified_views").notNull().default(0),
    source: text("source").notNull(),
    calculatedAt: ts("calculated_at").notNull().defaultNow(),
  },
  (t) => [primaryKey({ columns: [t.articleId, t.day, t.source] })],
);

// ---------- globals & jobs ----------
/** Homepage, navigation and site settings globals, stored as validated JSON by key. */
export const settings = pgTable("settings", {
  key: text("key").primaryKey(),
  value: jsonb("value").notNull(),
  updatedAt: ts("updated_at").notNull().defaultNow(),
  updatedBy: integer("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const jobs = pgTable(
  "jobs",
  {
    id: serial("id").primaryKey(),
    type: text("type").notNull(),
    payload: jsonb("payload").notNull().default({}),
    dedupeKey: text("dedupe_key"),
    runAt: ts("run_at").notNull().defaultNow(),
    status: jobStatusEnum("status").notNull().default("pending"),
    attempts: integer("attempts").notNull().default(0),
    maxAttempts: integer("max_attempts").notNull().default(5),
    lastError: text("last_error"),
    lockedAt: ts("locked_at"),
    completedAt: ts("completed_at"),
    createdAt: ts("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("jobs_dedupe_idx").on(t.dedupeKey),
    index("jobs_due_idx").on(t.status, t.runAt),
  ],
);
