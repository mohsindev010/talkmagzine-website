import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { countPublic, getCategoryBySlug, getLatest } from "@/lib/content/queries";
import { getSiteSettings } from "@/lib/content/settings";
import { env } from "@/lib/env";
import { ArticleCard } from "./ArticleCard";
import { PageHeader } from "./PageHeader";
import { Pagination } from "./Pagination";
export { parsePage } from "@/lib/pagination";

/** Stories per page: one lead story, four rows beside it, then two rows of four tiles. */
export const CATEGORY_PAGE_SIZE = 13;

export const categoryHref = (slug: string, page: number) => (page <= 1 ? `/category/${slug}/` : `/category/${slug}/page/${page}/`);

async function load(slug: string) {
  const category = await getCategoryBySlug(slug.toLowerCase());
  if (!category) return null;
  const total = await countPublic({ categoryId: category.id });
  const pages = Math.max(1, Math.ceil(total / CATEGORY_PAGE_SIZE));
  return { category, total, pages };
}

export async function categoryMetadata(slug: string, page: number): Promise<Metadata> {
  const found = await load(slug);
  if (!found || page > found.pages) return {};
  const { category, total } = found;
  const site = await getSiteSettings();
  const base = category.seoTitle?.trim() || category.name;
  return {
    title: page > 1 ? `${base} – Page ${page}` : base,
    description: category.seoDescription?.trim() || category.description?.trim() || `The latest ${category.name} stories from ${site.name}.`,
    alternates: { canonical: `${env.SITE_URL}${categoryHref(category.slug, page)}` },
    // Empty categories and those the editor marked not indexable stay out of search engines.
    ...(!category.indexable || total === 0 ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A category listing in the approved design: the homepage's Latest block, then its tile grid. */
export async function CategoryView({ slug, page }: { slug: string; page: number }) {
  const found = await load(slug);
  if (!found) notFound();
  const { category, total, pages } = found;
  if (slug !== category.slug) permanentRedirect(categoryHref(category.slug, page));
  if (page > pages) notFound();

  const site = await getSiteSettings();
  const tz = site.editorialTimezone;
  const stories = await getLatest({ limit: CATEGORY_PAGE_SIZE, offset: (page - 1) * CATEGORY_PAGE_SIZE, categoryId: category.id });
  const [lead, ...rest] = stories;
  const rows = rest.slice(0, 4);
  const tiles = rest.slice(4);

  return (
    <>
      <div className="shell">
        <PageHeader
          crumbs={[{ href: categoryHref(category.slug, 1), label: category.name }]}
          kicker="Category"
          count={`${total.toLocaleString("en-US")} ${total === 1 ? "story" : "stories"}${pages > 1 ? ` · Page ${page} of ${pages}` : ""}`}
          title={category.name}
          deck={category.description}
        />
      </div>

      {!lead ? (
        <section className="shell section">
          <p className="empty-state">There are no stories in this category yet.</p>
        </section>
      ) : (
        <>
          <section className="shell section browse" aria-labelledby="category-latest">
            <div className="section-heading">
              <h2 id="category-latest">{page === 1 ? `Latest in ${category.name}` : `${category.name}, page ${page}`}</h2>
            </div>
            <div className="browse-layout">
              <ArticleCard story={lead} variant="featured" timeZone={tz} imageLoading="eager" />
              {rows.length > 0 && (
                <div className="browse-list">
                  {rows.map((s) => (
                    <ArticleCard key={s.id} story={s} variant="row" timeZone={tz} />
                  ))}
                </div>
              )}
            </div>
          </section>

          {tiles.length > 0 && (
            <section className="shell section trending" aria-labelledby="category-more">
              <div className="section-heading">
                <h2 id="category-more">More {category.name}</h2>
              </div>
              <div className="trending-grid">
                {tiles.map((s) => (
                  <ArticleCard key={s.id} story={s} variant="tile" timeZone={tz} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <Pagination current={page} total={pages} href={(n) => categoryHref(category.slug, n)} />
    </>
  );
}
