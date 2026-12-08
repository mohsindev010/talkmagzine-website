import Link from "next/link";
import { getLatest } from "@/lib/content/queries";
import { StoryImage } from "@/components/editorial/ArticleCard";
import { PageHeader } from "@/components/editorial/PageHeader";

/**
 * 404 content in the approved design: the page header, the design's search form, and the
 * newest stories in the search panel's result list. Next.js sends this file with every
 * route, so it uses server components only (no save buttons or other client code).
 */
export async function NotFoundContent() {
  const latest = await getLatest({ limit: 5 }).catch(() => []);
  return (
    <>
      <div className="shell">
        <PageHeader kicker="404" title="Page not found" deck="This page may have moved, or the address may be mistyped. Try searching for the story instead.">
          <form className="search-form page-search" role="search" action="/search/">
            <label className="visually-hidden" htmlFor="not-found-query">
              Search by story or topic
            </label>
            <input id="not-found-query" type="search" name="q" placeholder="Search by story or topic" autoComplete="off" required />
            <button className="button button-dark" type="submit">
              Search site
            </button>
          </form>
        </PageHeader>
      </div>

      {latest.length > 0 && (
        <section className="shell section" aria-labelledby="not-found-latest">
          <div className="section-heading">
            <h2 id="not-found-latest">Latest stories</h2>
            <Link className="button button-outline" href="/">
              Back to the homepage
            </Link>
          </div>
          <ul className="results">
            {latest.map((s) => (
              <li key={s.id} className="result">
                <Link href={`/${s.slug}/`}>
                  <StoryImage story={s} />
                  <span>
                    {s.category && <small>{s.category.name}</small>}
                    {s.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
