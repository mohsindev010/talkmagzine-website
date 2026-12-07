# TalkTrend rebuild: progress log

This file is the hand-off point between work sessions. Update it at the end of each session.

## Decisions

| Date | Decision | Notes |
|---|---|---|
| 2026-12-07 | Build our own CMS (not Payload) | Owner's choice after being told it adds roughly 3–5 weeks. Where the dev prompt says "Payload", read "our CMS". |
| 2026-12-07 | Next.js 16.5 App Router + TypeScript, pnpm | `cacheComponents` is off for now so that missing content returns a real 404. Caching is added with tags later. |
| 2026-12-07 | PostgreSQL via Drizzle ORM | Local: PGlite served over TCP (`pnpm db:server`). Production: Neon. Both use the same `pg` driver and migrations. |
| 2026-12-07 | Content imported from the live WordPress REST API | The API is public (the roadmap said it was blocked). Images are deferred by the owner. |
| 2026-12-07 | Design rebuilt from roadmap tokens | The approved design's source isn't available. Visual-fidelity checks stay blocked until screenshots are supplied. |

## Done

- [x] Project scaffold, environment validation, `.env.example`
- [x] Full CMS schema (`src/db/schema.ts`) and versioned migrations (`src/db/migrations`)
- [x] Route registry with reserved system and tool paths (`src/lib/content/routes.ts`)
- [x] Allowlisted HTML sanitiser shared by the importer and the editor (`src/lib/content/html.ts`)
- [x] Repeatable WordPress importer: dry-run, offline snapshot, conflict policy, fingerprints, reports (`scripts/import-wordpress`)
- [x] First import: 471 articles, 9 pages, 16 categories, 44 tags, 1 author, 510 media records (metadata only)
- [x] Repeat-import check: the second run wrote 0 articles and 0 pages (480 unchanged) and created no duplicates
- [x] Design system (tokens, fonts, global styles) and Header, Footer, StoryCard, FeaturedCover, ToolStrip, TopicTiles, SectionHeader
- [x] Homepage reading live CMS data: cover (editor picks, else newest), tool strip, latest + section filters, optional spotlight and editor's picks (hidden when not curated), category rails, topics. Screenshot-checked at 1440, 768 and 390.

## Next tasks

1. Public routes: `/[slug]/` article/page resolver, category + pagination, author, search, 404
2. Homepage performance: tag-based caching (about 0.5s per uncached render locally)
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
- The media API returned 510 items against a header total of 511 (one is probably not public).

## Blocker register

| # | Blocker | Blocks | Does not block | Owner |
|---|---|---|---|---|
| B1 | Authorised WordPress export (drafts, private, menus, redirects, comments) | Full reconciliation (A01) | CMS, templates, importer | Site owner |
| B2 | Image files (deferred by owner) | Media durability checks (A04, A05) | Everything else; media records keep legacy URLs | Owner, later |
| B3 | API Ninjas account access (new key, plan limits, terms) | Live celebrity lookup verification | Adapter, normalised contract, manual fallback, failure states | Site owner |
| B4 | Email provider and recipients | Real delivery checks (A32) | Durable submissions, retry queue | Site owner |
| B5 | Approved design screenshots or source | Visual-fidelity sign-off | Building templates from tokens | Site owner |
| B6 | Publisher identity, address and legal text verification | Publishing policy pages as final | Importing them flagged `needsOwnerReview` | Site owner |
| B7 | Hosting, Neon and production domain access | Staging deploy, cutover | Local development | Site owner |

## How to run

```
pnpm install
cp .env.example .env.local      # then set APP_SECRET
pnpm db:server                   # terminal 1, leave running
pnpm db:migrate
pnpm import:wp                   # or --dry-run / --offline
pnpm dev                         # terminal 2
```
