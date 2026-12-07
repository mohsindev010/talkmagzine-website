import Link from "next/link";
import { getActiveCategories, getCardsByIds, getLatest, type StoryCard as Story } from "@/lib/content/queries";
import { getHomepageSettings, getSiteSettings } from "@/lib/content/settings";
import { FeaturedCover } from "@/components/editorial/FeaturedCover";
import { StoryCard } from "@/components/editorial/StoryCard";
import { SectionHeader } from "@/components/editorial/SectionHeader";
import { ToolStrip } from "@/components/editorial/ToolStrip";
import { TopicTiles } from "@/components/editorial/TopicTiles";

// Reads the CMS on every request so publishing and withdrawal show immediately.
export const dynamic = "force-dynamic";

/**
 * Homepage rules (roadmap §10):
 *  - Cover: editor-ordered featured stories; falls back to the newest stories.
 *  - Latest: publication date descending, stable id tie-break; skips stories already on the cover.
 *  - Spotlight / Editor's Picks: only when an editor has chosen stories. Never auto-filled.
 *  - Category rails: the category's own newest stories, skipping ones already shown above.
 *  - No "most read" or "trending" section until real analytics data exists.
 */
export default async function HomePage() {
  const [home, site, categories] = await Promise.all([getHomepageSettings(), getSiteSettings(), getActiveCategories()]);
  const tz = site.editorialTimezone;
  const shown = new Set<number>();
  const take = (stories: Story[]) => {
    stories.forEach((s) => shown.add(s.id));
    return stories;
  };

  // Cover
  let cover = await getCardsByIds(home.featuredIds);
  if (cover.length < 4) {
    const fill = await getLatest({ limit: 4 - cover.length, excludeIds: cover.map((c) => c.id) });
    cover = [...cover, ...fill];
  }
  take(cover);
  const [lead, ...secondary] = cover;

  const spotlight = home.spotlightId ? take(await getCardsByIds([home.spotlightId]))[0] : undefined;
  const picks = take(await getCardsByIds(home.editorsPickIds.filter((id) => !shown.has(id))));
  const latest = take(await getLatest({ limit: home.latestCount, excludeIds: [...shown] }));

  const bySlug = new Map(categories.map((c) => [c.slug, c]));
  const rails: { category: (typeof categories)[number]; stories: Story[] }[] = [];
  for (const slug of home.categoryRails) {
    const category = bySlug.get(slug);
    if (!category) continue;
    const stories = take(await getLatest({ limit: 4, categoryId: category.id, excludeIds: [...shown] }));
    if (stories.length >= 2) rails.push({ category, stories }); // hide thin rails rather than pad them
  }

  if (!lead) {
    return (
      <div className="wrap section empty-state">
        <h1>No stories published yet</h1>
        <p>Published stories will appear here.</p>
      </div>
    );
  }

  return (
    <>
      <h1 className="visually-hidden">{site.name}</h1>
      <div className="wrap section section--first">
        <FeaturedCover lead={lead} secondary={secondary} timeZone={tz} />
      </div>

      <ToolStrip />

      <section className="section wrap" aria-labelledby="latest-heading">
        <SectionHeader id="latest-heading" title="Latest stories" />
        <nav className="filters" aria-label="Browse latest by section">
          <ul>
            <li>
              <span className="filter filter--active" aria-current="true">
                All
              </span>
            </li>
            {categories.slice(0, 6).map((c) => (
              <li key={c.slug}>
                <Link className="filter" href={`/category/${c.slug}/`}>
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="grid grid--4">
          {latest.map((s) => (
            <StoryCard key={s.id} story={s} timeZone={tz} showExcerpt />
          ))}
        </div>
      </section>

      {spotlight && (
        <section className="spotlight" aria-labelledby="spotlight-heading">
          <div className="wrap spotlight__inner">
            <p className="spotlight__label">{home.spotlightLabel}</p>
            <h2 id="spotlight-heading" className="spotlight__title">
              <Link href={`/${spotlight.slug}/`}>{spotlight.title}</Link>
            </h2>
            {spotlight.excerpt && <p className="spotlight__deck">{spotlight.excerpt}</p>}
            <Link href={`/${spotlight.slug}/`} className="button button--accent">
              Read the story
            </Link>
          </div>
        </section>
      )}

      {picks.length > 0 && (
        <section className="section wrap" aria-labelledby="picks-heading">
          <SectionHeader id="picks-heading" title="Editor's picks" />
          <div className="grid grid--4">
            {picks.map((s) => (
              <StoryCard key={s.id} story={s} timeZone={tz} />
            ))}
          </div>
        </section>
      )}

      {rails.map(({ category, stories }) => (
        <section key={category.slug} className="section wrap" aria-labelledby={`rail-${category.slug}`}>
          <SectionHeader
            id={`rail-${category.slug}`}
            title={category.name}
            href={`/category/${category.slug}/`}
            linkLabel={`All ${category.name}`}
          />
          <div className="rail">
            <div className="rail__lead">
              <StoryCard story={stories[0]} timeZone={tz} showExcerpt />
            </div>
            <div className="rail__list">
              {stories.slice(1).map((s) => (
                <StoryCard key={s.id} story={s} variant="row" timeZone={tz} />
              ))}
            </div>
          </div>
        </section>
      ))}

      <TopicTiles topics={categories} />
    </>
  );
}
