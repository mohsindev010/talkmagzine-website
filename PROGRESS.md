# TalkTrend rebuild: progress log

This file is the hand-off point between work sessions. Update it at the end of each session.

## Decisions

| Date | Decision | Notes |
|---|---|---|
| 2026-12-07 | Build our own CMS (not Payload) | Owner's choice after being told it adds roughly 3–5 weeks. Where the dev prompt says "Payload", read "our CMS". |
| 2026-12-07 | Next.js 16.5 App Router + TypeScript, pnpm | `cacheComponents` is off for now so that missing content returns a real 404. Caching is added with tags later. |
| 2026-12-07 | PostgreSQL via Drizzle ORM | Local: PGlite served over TCP (`pnpm db:server`). Production: Neon. Both use the same `pg` driver and migrations. |
| 2026-12-07 | Content imported from the live WordPress REST API | The API is public (the roadmap said it was blocked). Images are deferred by the owner. |
| 2026-12-07 | ~~Design rebuilt from roadmap tokens~~ → **Approved design used as-is** | The owner supplied the saved approved design. Its stylesheet is now `globals.css` and its markup is reproduced in the components, driven by CMS data. The reference files are in `design-reference/`, which is not committed. |
| 2026-12-07 | Honest section labels | The design's "Hot This Week" and "Who's Trending" imply traffic data we don't have. They are shown as "More to Read" (the next-newest stories) and "Tech Trends" (the newest Tech Trends stories) until analytics exist. |
| 2026-12-07 | Images live in `public/media/`, filed by where they are used, and are committed (owner approved) | Folders are flat, with no folder per article: `blog/` (featured and body images), `pages/`, `tools/`, `brand/`, and `unattached/` (used nowhere). If two files share a name, the later one is prefixed with its article name. `pnpm media:sync` runs download → article images → organise. `media.legacyUrl` and `data-legacy-src` keep every original address. Images uploaded through the CMS later need writable storage (B2). |
| 2026-12-08 | CMS at /admin/, editor behaves like the owner's other CMS (Custom Rigid Boxes CMS) | Draft vs publish, visual editor toolbar, FAQ paste-detect + FAQPage JSON-LD, Schema tab, renameable media paths, related picker, header & footer draft/publish. User guide: `CMS.md`. |
| 2026-12-08 | CMS login is a single admin password (Option A) | `CMS_ADMIN_PASSWORD` + `CMS_SESSION_SECRET`; HMAC-signed cookie scoped to /admin, 12 h, invalidated by a password change; 5 wrong tries per 15 min. The `users`/`sessions` tables stay unused until per-person accounts are wanted. |
| 2026-12-08 | Celebrity tools use API Ninjas server-side (owner chose to reuse the old site's key for now; rotate it). Tool pages restore the original WordPress copy word for word (owner's choice, including claims the tools don't back up). Measurements come from the API only: height, no shoe size or body measurements | Key in `.env.local` as `API_NINJAS_KEY`. Long copy and FAQs are the CMS pages at the tool addresses; hero, trust notes and tool labels are in `components/editorial/ToolPage.tsx`. The celebrity age tool uses 28 Feb for leap-day birthdays (its copy says so); the homepage calculator keeps 1 Mar. |
| 2026-12-08 | CMS uploads are stored in Postgres (`media_blobs`), served at `/uploads/<name>` | Works the same locally and on Neon without extra storage, so B2 no longer blocks uploads (10 MB per file). Imported images stay in `public/media/`; renaming one adds an `/uploads/` path that streams the original file. |
| 2026-12-09 | Site audit (talktrend-site-audit-2026-12-09.pdf), first fixes applied to the Neon database | **Deleted** 11 articles at the owner's request (404, no redirect): patricia-lee-lloyd, ghetts-net-worth, amy-sherrill, about-zaqrutcadty7-bonus, scott-porter-holden, 18552311590-complete-verification-guide, how-much-is-zupfadtazak, candizi-sweet-wellness-trend, semaglutide-peptide-research, joey-loftsgard-legacy-kindness-integrity, reality-stars-behind-bars. Each full row is kept in `revisions` (source "system"). Tool: `pnpm articles:retire`. Also corrected the "painkillers do more harm than good" claim (managing-chronic-pain-in-seniors) and removed writer notes from roof-installation-and-repair, sfm-compile-club, run-3-unbanned-g-plus, how-unbanned-game-sites-work, why-students-search-unbanned-g-plus (previous versions in `revisions`). |
| 2026-12-09 | Tool copy now matches what the tools do (reverses the 2026-12-08 "word for word" choice) | Removed promised comparisons, income breakdowns, rankings, wealth timelines, age-difference and custom-date modes, trending bar, feedback button, "10,000+ verified" and "cross-referenced with IMDb/Wikipedia" from the tool pages (CMS bodies, FAQs, hero/trust copy). The net worth result names its source and lookup date. The celebrity search form works before the page script loads (`method=get`, `name="name"`). `/tools/word-finder/` → 308 to `/tools/?tool=words#tools`. |
| 2026-12-08 | Public pages moved into the `(site)` route group | The root layout is only the document shell, so /admin has its own frame. `(site)/not-found.tsx` (inside the frame) and `app/not-found.tsx` (brings the frame) avoid a doubled header. |

## Done

- [x] Project scaffold, environment validation, `.env.example`
- [x] Full CMS schema (`src/db/schema.ts`) and versioned migrations (`src/db/migrations`)
- [x] Route registry with reserved system and tool paths (`src/lib/content/routes.ts`)
- [x] Allowlisted HTML sanitiser shared by the importer and the editor (`src/lib/content/html.ts`)
- [x] Repeatable WordPress importer: dry-run, offline snapshot, conflict policy, fingerprints, reports (`scripts/import-wordpress`)
- [x] First import: 471 articles, 9 pages, 16 categories, 44 tags, 1 author, 510 media records (metadata only)
- [x] Repeat-import check: the second run wrote 0 articles and 0 pages (480 unchanged) and created no duplicates
- [x] Homepage re-skinned to the approved design, section by section:
  - utility bar and masthead, nav with Business/More menus
  - Editor's Picks cover switcher
  - Tools panel: age and manual net worth work in the browser
  - Latest Articles with filters, and Star Spotlight
  - Explore by Topic
  - More to Read and Tech Trends
  - footer
  - Screenshot-checked at 1440 and 390.
- [x] Media library downloaded: 510 of 510 files (about 38 MB), 0 failed, 0 rejected. A re-run verifies all 510 and downloads nothing. The homepage serves only `/media/…` images.
- [x] Article body images copied (`pnpm media:articles`). 32 distinct images were found in 19 articles and 1 page: 25 downloaded and 7 matched to existing library files, with 0 failures. All 50 `<img>` tags now point at `/media/…`, and the original address is kept in `data-legacy-src`. The importer applies the same rewrite, so re-imports keep the local paths; two offline re-imports were checked, and the second wrote 0. `public/media` now holds 535 files (44 MB).
- [x] Media organised: 497 in `blog/`, 1 in `pages/`, 12 in `tools/`, 5 in `brand/`, 20 in `unattached/`. Checks: all 535 records and all 50 body images resolve to real files; re-running `media:sync` changes nothing; a second offline re-import writes 0.
- [x] Search dialog ("/" shortcut) backed by `/api/search/` (Postgres full-text), and a reading list (localStorage, cross-tab) with toasts
- [x] Article page `/[slug]/` in the approved design. The design's article stylesheet was added to `globals.css` unchanged. The route resolves through the `routes` table and `redirects`, and returns a real 404 otherwise; upper-case URLs redirect to lower-case.
  - Parts: breadcrumb, hero, byline, save, copy link, share column, Preferred Sources, Ask AI (copy prompt), mobile and sticky outline with the current section highlighted, reading progress, related stories, and author box.
  - SEO: metadata, canonical, Open Graph and Twitter tags, plus Article and BreadcrumbList JSON-LD.
  - Section anchors match the design (`section-…`).
  - CMS pages (About, policies) use the same design pieces without the picture or reader tools.
  - Screenshot-checked against the design at 1440 and 390, including tables and body images.
- [x] Category pages `/category/{slug}/`, with WordPress-style page addresses (`/page/2/`; `/page/1/` and upper-case addresses redirect). 13 stories per page: the homepage's Latest block (one lead story and four rows), then a tile grid, then page numbers. Empty categories show an empty state and are noindex. Pages past the last one return 404.
- [x] Search page `/search/?q=` (full-text, 12 per page, never indexed). Old WordPress `/?s=` links redirect to it. With no query or no results, it shows the latest stories.
- [x] Styled 404 page: headline, search form, and the latest stories in the search panel's list. It uses server components only, because Next.js loads it with every page.
- [x] Tool pages: `/celebrity-age-calculator/` and `/celebrity-net-worth-calculator/` each have their own hero, calculator, trust notes, the original content (CMS page body) and FAQ accordion with FAQPage JSON-LD. Age: celebrity lookup or typed date, exact age, totals, life progress, generation, milestone timeline, age at death, copy/share. Net worth: lookup with estimated net worth (whole dollars; fixes F05), tier, nationality, occupation, status, height. `/tools/` (not on the old site) keeps the homepage toolkit.
- [x] Site search shows a celebrity profile card (height, age, birthday, net worth, nationality…) when the query names a star (`taylor swift height`). Lookups go through `/api/celebrity/` (rate-limited, cached a day; misses an hour).
- [x] All of these use the design's own classes. The only new CSS is pagination layout and the search-form spacing (marked "Addition" in `globals.css`). Screenshot-checked at 1440 and 390.
- [x] Favicon: the owner's logo SVG (`src/app/icon.svg`), plus a 180×180 Apple touch icon made from it. The Next.js starter `favicon.ico` was removed.
- [x] Author photo for Jabeen Sahiba: `public/media/authors/` (a new flat folder the organiser knows about) and the `media:authors` script, which is now part of `media:sync`.
- [x] Article byline shows the author photo (falls back to initials). The bottom author box uses the design's role and bio for Jabeen Sahiba, which the owner confirmed; `media:authors` fills them in only while no role is set in the CMS.
- [x] Editor's Picks rotates every 6 s with the design's own cover transition. It pauses on hover, keyboard focus and hidden tabs, never moves with reduced motion, and announces only stories the reader chose.
- [x] Homepage "Latest Articles" redesigned at the owner's request (departs from the approved design): lead story with summary and "Read the story", a dated timeline of the next four, spotlight beside them (wide) or as a band below (under 75rem). Topic filters hide the repeated category label and add "See all" links; row save buttons show on hover/focus on pointer devices. Styles are one labelled block at the end of `globals.css`.
- [x] Article text spacing tightened at the owner's request: line height 1.8 → 1.65, paragraph gap 1.18em → .85em, h2 1.65em → .9em above, h3 1.35em → .8em above (override at the end of `globals.css`). Empty headings left by WordPress (one article) are dropped.
- [x] `lib/tools/age.ts` (date-only, leap-day → 1 Mar, month-end clamping) and `lib/tools/money.ts` (one formatter; fixes F05), with 11 unit tests
- [x] CMS (`/admin/`, guide in `CMS.md`). Migration `0002_cms_editor` adds `draft`, `faqs`, `custom_schema` to articles and pages, plus `media_blobs`, `media_paths` and `media.storage_path`.
  - Sign-in, proxy redirect and a `requireAdmin()` check in every CMS page and server action.
  - Articles and pages: list (search, status and category filters), editor (Content, Details, FAQs, SEO, Schema, Related, History), Save draft / Publish / Schedule / Unpublish / Discard / Delete, and a Preview that uses the public template (`components/article/ArticleTemplate.tsx`, shared with `/[slug]/`).
  - Publishing registers the route, and a changed address of a live item gets a 301 automatically.
  - Tiptap 3 editor with an iframe node. It opens in HTML view when a body holds markup it can't keep.
  - Media library: upload (checked by file bytes, SVG refused), rename path, alt text, usage counts, delete.
  - Categories, tags (with merge), authors, homepage picks, header & footer (now CMS data; defaults equal the old hard-coded menus), redirects, settings.
  - The public article and page templates render FAQs plus FAQPage and custom JSON-LD.
  - Checked in a real headless browser against the dev server: create, format, FAQ and schema, save, publish, draft on a live article, rename to a 308 redirect, delete to a 404; media upload (3 MB), rename, both paths 200, delete to 404; header draft/publish; homepage; redirects; categories. All test data was removed through the CMS itself.

## Next tasks

1. Public routes: author pages (then link author names)
2. Homepage: owner review against the approved design. Then performance: tag-based caching (about 0.5s per uncached render locally)
3. SEO layer: metadata, canonical, JSON-LD, sitemap, robots, RSS, `/?s=` handling
4. Admin follow-ups: celebrity list editor for the tools (after B3, when the calculators read the `people` table), author pages, per-person accounts if writers join. Redirects only match one-level addresses (`/old-post/`); deeper WordPress URLs need a catch-all route.
5. Tools: word finder, age (API Ninjas adapter, server-side), net worth (normalised amounts)
6. Submissions, jobs runner (scheduling, mail retries)
7. Tests: date arithmetic, money formatting, eligibility, permissions, route collisions

## Live-site findings (2026-12-07)

- 16 categories exist, not 9. Extra ones include How to (30 posts), Business Advice, Gadgets & Reviews, Politics & Culture, AI & Future (0), Mobile & Apps (0) and Uncategorized (0).
- The celebrity tools call **API Ninjas** (`/v1/celebrity`) from the browser, and **the API key is embedded in the public page HTML**. The rebuild calls it server-side. **The owner should rotate that key.**
- The age tool's built-in celebrity list contains test records published live ("David Putin", "Putin", born 2013).
- The amount bug (F05) is confirmed in the plugin source: the value is divided by 1,000,000 and then "M"/"million" is appended in two different places.
- Google AdSense runs on the site. Keep `ads.txt` and the ad setup at cutover.
- Unexpected public pages: `/custom-code/` and `/magizineculture/`. These are in the review queue in the import report.
- Images inside article bodies: 26 in 19 articles, and 22 of them are temporary Google Docs links (`lh7-rt.googleusercontent.com`) that can stop working at any time. These are now copied locally; see Done.
- The media API returned 510 items against a header total of 511 (one is probably not public).

## Blocker register

| # | Blocker | Blocks | Does not block | Owner |
|---|---|---|---|---|
| B1 | Authorised WordPress export (drafts, private, menus, redirects, comments) | Full reconciliation (A01) | CMS, templates, importer | Site owner |
| ~~B2~~ | ~~Image rights confirmation~~ (resolved 2026-12-08: owner confirmed rights to the copied images) | | | |
| B3 | API Ninjas account: a **new** key, plan limits, terms. The lookup works now with the old (publicly exposed) key | Rotating the key | Adapter, normalised contract, manual fallback, failure states | Site owner |
| B4 | Email provider and recipients | Real delivery checks (A32) | Durable submissions, retry queue | Site owner |
| ~~B5~~ | ~~Approved design source~~ (resolved 2026-12-07: saved page supplied) | | | |
| B6 | Publisher identity, address and legal text verification | Publishing policy pages as final | Importing them flagged `needsOwnerReview` | Site owner |
| B7 | Hosting, Neon and production domain access | Staging deploy, cutover | Local development | Site owner |
| ~~B8~~ | ~~Five-letter word list for Word Finder~~ (resolved 2026-12-08: owner approved the public-domain ENABLE list; 8,636 words in `src/lib/tools/five-letter-words.ts`, rebuilt with `pnpm words:build path/to/enable1.txt`) | | | |
| F09 | Article page content the design shows that we don't have: a short hand-written summary under the headline (we show the SEO description), custom cover artwork (we show the featured image), and the author's role and bio. Her bio comes from WordPress. (Photo resolved 2026-12-07: the owner confirmed the design's photo. It is in `public/media/authors/` and linked by `pnpm media:authors`.) | Matching those details exactly | The page itself | Site owner |
| ~~F10~~ | (Resolved 2026-12-08: owner chose to restore the original copy word for word.) Calculator page copy. The imported WordPress text and SEO descriptions describe a live celebrity name lookup, comparisons and rankings that the rebuild doesn't have yet (B3), and the old page also lists test records. That copy is hidden, and the pages use the design's tool descriptions instead. This may affect search ranking for those two pages until new copy is written. | Final tool-page copy | The working calculators | Site owner |
| ~~F08~~ | ~~Footer contact email, postal address and social links~~ (resolved 2026-12-08: owner confirmed them) | | | |

## How to run

```
pnpm install
cp .env.example .env.local      # then set APP_SECRET
pnpm db:server                   # terminal 1, leave running
pnpm db:migrate
pnpm import:wp                   # or --dry-run / --offline
pnpm dev                         # terminal 2
```

Moving to Neon (done 2026-12-08: separate Neon project, US East, pooled URL in `.env.local`):

```
# with DATABASE_URL pointing at the new, empty Neon database
pnpm db:migrate                  # create the tables
pnpm db:copy                     # copy every row from the local PGlite server (pnpm db:server)
```

`db:copy` refuses to write into a table that already has rows, copies all-or-nothing, and checks row counts afterwards.
