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
- [x] `lib/tools/age.ts` (date-only, leap-day → 1 Mar, month-end clamping) and `lib/tools/money.ts` (one formatter; fixes F05), with 11 unit tests

## Next tasks

1. Public routes: `/[slug]/` article/page resolver, category + pagination, author, search, 404
2. Homepage: owner review against the approved design. Then performance: tag-based caching (about 0.5s per uncached render locally)
3. SEO layer: metadata, canonical, JSON-LD, sitemap, robots, RSS, `/?s=` handling
4. Admin: login/sessions, roles, article editor, workflow transitions, revisions, homepage curation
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
| B2 | Storage for new CMS uploads in production (the imported images are committed) and image rights confirmation | Deploying images, A04/A05 sign-off | Local development | Site owner |
| B3 | API Ninjas account access (new key, plan limits, terms) | Live celebrity lookup verification | Adapter, normalised contract, manual fallback, failure states | Site owner |
| B4 | Email provider and recipients | Real delivery checks (A32) | Durable submissions, retry queue | Site owner |
| ~~B5~~ | ~~Approved design source~~ (resolved 2026-12-07: saved page supplied) | | | |
| B6 | Publisher identity, address and legal text verification | Publishing policy pages as final | Importing them flagged `needsOwnerReview` | Site owner |
| B7 | Hosting, Neon and production domain access | Staging deploy, cutover | Local development | Site owner |
| B8 | Five-letter word list for Word Finder | Word Finder results. Until then it says plainly that it can't search yet. | Everything else | Site owner (or approve a licensed public list) |
| F08 | Confirm the footer contact email, postal address and social links (taken from the design and live site) | Final footer | Rendering. Values are CMS settings and can be cleared. | Site owner |

## How to run

```
pnpm install
cp .env.example .env.local      # then set APP_SECRET
pnpm db:server                   # terminal 1, leave running
pnpm db:migrate
pnpm import:wp                   # or --dry-run / --offline
pnpm dev                         # terminal 2
```
