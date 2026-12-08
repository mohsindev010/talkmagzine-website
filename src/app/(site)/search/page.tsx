import type { Metadata } from "next";
import { permanentRedirect } from "next/navigation";
import { getLatest, searchStories } from "@/lib/content/queries";
import { getSiteSettings } from "@/lib/content/settings";
import { ArticleCard } from "@/components/editorial/ArticleCard";
import { PageHeader } from "@/components/editorial/PageHeader";
import { Pagination } from "@/components/editorial/Pagination";
import { CelebrityCard } from "@/components/tools/CelebrityCard";
import { nameFromQuery } from "@/lib/tools/celebrity";
import { lookupCelebrity } from "@/lib/tools/celebrity-api";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 12;

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

export async function generateMetadata({ searchParams }: PageProps<"/search">): Promise<Metadata> {
  const q = first((await searchParams).q).trim();
  // Result pages are never indexed: they would be thin, endless duplicates of the site.
  return { title: q ? `Search results for “${q.slice(0, 80)}”` : "Search", robots: { index: false, follow: true } };
}

/** Full search results, in the same rows as the homepage's Latest list. */
export default async function SearchPage({ searchParams }: PageProps<"/search">) {
  const sp = await searchParams;
  const q = first(sp.q).trim().slice(0, 200);
  const rawPage = first(sp.page);
  const page = /^\d{1,4}$/.test(rawPage) && Number(rawPage) >= 1 ? Number(rawPage) : 1;
  const href = (n: number) => `/search/?q=${encodeURIComponent(q)}${n > 1 ? `&page=${n}` : ""}`;
  if (rawPage && (rawPage === "1" || page === 1)) permanentRedirect(href(1));

  const site = await getSiteSettings();
  const tz = site.editorialTimezone;
  // "taylor swift height" → look up "taylor swift" alongside the story search (first page only).
  const celebName = q && page === 1 ? nameFromQuery(q) : null;
  const [{ total, results }, celeb] = await Promise.all([
    q ? searchStories(q, { limit: PAGE_SIZE, offset: (page - 1) * PAGE_SIZE }) : Promise.resolve({ total: 0, results: [] }),
    celebName ? lookupCelebrity(celebName) : Promise.resolve(null),
  ]);
  const person = celeb?.ok ? (celeb.people[0] ?? null) : null;
  // Link the profile to our own biography when a result's title names the star.
  const bioStory = person ? results.find((r) => r.title.toLowerCase().includes(person.name.toLowerCase())) : undefined;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const latest = q && total > 0 ? [] : await getLatest({ limit: 6 });

  const status = !q
    ? "Search by story or topic."
    : total === 0
      ? `No stories match “${q}”.`
      : `${total.toLocaleString("en-US")} ${total === 1 ? "story matches" : "stories match"} “${q}”${pages > 1 ? ` · Page ${Math.min(page, pages)} of ${pages}` : ""}`;

  return (
    <>
      <div className="shell">
        <PageHeader crumbs={[{ href: "/search/", label: "Search" }]} title={q ? `Results for “${q}”` : "Search stories"}>
          <form className="search-form page-search" role="search" action="/search/">
            <label className="visually-hidden" htmlFor="search-page-query">
              Search by story or topic
            </label>
            <input id="search-page-query" type="search" name="q" defaultValue={q} placeholder="Search by story or topic" autoComplete="off" required />
            <button className="button button-dark" type="submit">
              Search site
            </button>
          </form>
          <p className="panel-status" role="status">
            {status}
          </p>
        </PageHeader>
      </div>

      {person && (
        <div className="shell section">
          <CelebrityCard person={person} bio={bioStory ? { href: `/${bioStory.slug}/`, title: bioStory.title } : null} />
        </div>
      )}

      {results.length > 0 && (
        <section className="shell section" aria-label="Search results">
          <div className="browse-list">
            {results.map((s) => (
              <ArticleCard key={s.id} story={s} variant="row" timeZone={tz} />
            ))}
          </div>
        </section>
      )}

      {q && total > 0 && page > pages && <p className="shell empty-state">That page of results doesn’t exist.</p>}

      {latest.length > 0 && (
        <section className="shell section" aria-labelledby="search-latest">
          <div className="section-heading">
            <h2 id="search-latest">Latest stories</h2>
          </div>
          {q && <p className="empty-state">Try another keyword, or browse the newest stories.</p>}
          <div className="browse-list">
            {latest.map((s) => (
              <ArticleCard key={s.id} story={s} variant="row" timeZone={tz} />
            ))}
          </div>
        </section>
      )}

      <Pagination current={page} total={pages} href={href} />
    </>
  );
}
