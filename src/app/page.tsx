import Link from "next/link";
import { getCardsByIds, getCategoryBySlug, getCategoryCovers, getLatest, type StoryCard } from "@/lib/content/queries";
import { getHomepageSettings, getSiteSettings } from "@/lib/content/settings";
import { ArticleCard, StoryImage, toSaved } from "@/components/editorial/ArticleCard";
import { CoverCollection } from "@/components/editorial/CoverCollection";
import { LatestBrowse, type BrowseSet } from "@/components/editorial/LatestBrowse";
import { Toolkit } from "@/components/editorial/Toolkit";
import { SaveButton } from "@/components/reader/SaveButton";

// Reads the CMS on every request so publishing and withdrawal show immediately.
export const dynamic = "force-dynamic";

const TOPICS = [
  { slug: "latest-trends", key: "latest" },
  { slug: "celebrity-bios", key: "celebs" },
  { slug: "fashion-style", key: "fashion" },
  { slug: "business-tycoons", key: "business" },
  { slug: "tech-trends", key: "tech" },
];

/** Splits "Name: Subtitle" so the spotlight can set the subtitle on its own line, as the design does. */
function splitTitle(title: string): [string, string | null] {
  const m = title.match(/^(.{3,60}?)\s*[:—–]\s+(.+)$/);
  return m ? [m[1], m[2]] : [title, null];
}

/**
 * Homepage, in the approved design's order. Content rules:
 *  - Editor's Picks: editor-chosen stories; until an editor picks, the newest four.
 *  - Latest Articles: publication date descending (id tie-break), with topic filters.
 *  - Star Spotlight: the editor's choice, else the newest Celebrity Bios story not already shown.
 *  - "More to Read" stands in for the design's "Hot This Week": there is no traffic data yet,
 *    so the section shows the next-newest stories and does not claim popularity.
 *  - "Tech Trends" stands in for "Who's Trending" for the same reason.
 */
export default async function HomePage() {
  const [home, site] = await Promise.all([getHomepageSettings(), getSiteSettings()]);
  const tz = site.editorialTimezone;

  const [celebs, tech, topicCats] = await Promise.all([
    getCategoryBySlug("celebrity-bios"),
    getCategoryBySlug("tech-trends"),
    Promise.all(TOPICS.map(async (t) => ({ ...t, category: await getCategoryBySlug(t.slug) }))),
  ]);

  const [picked, latest, celebLatest, techLatest] = await Promise.all([
    getCardsByIds(home.editorsPickIds.length ? home.editorsPickIds : home.featuredIds),
    getLatest({ limit: 10 }),
    celebs ? getLatest({ limit: 6, categoryId: celebs.id }) : Promise.resolve([]),
    tech ? getLatest({ limit: 5, categoryId: tech.id }) : Promise.resolve([]),
  ]);

  if (!latest.length) {
    return (
      <section className="shell section">
        <h1>No stories published yet</h1>
        <p>Published stories will appear here.</p>
      </section>
    );
  }

  const cover = picked.length ? picked.slice(0, 4) : latest.slice(0, 4);

  const browseSets: BrowseSet[] = [{ label: "Latest", stories: latest.slice(0, 5) }];
  if (celebLatest.length >= 2) browseSets.push({ label: "Celebrity Bios", stories: celebLatest.slice(0, 5) });
  if (techLatest.length >= 2) browseSets.push({ label: "Tech Trends", stories: techLatest.slice(0, 5) });

  const shown = new Set([...cover, ...latest.slice(0, 5)].map((s) => s.id));
  let spotlight: StoryCard | undefined;
  if (home.spotlightId) [spotlight] = await getCardsByIds([home.spotlightId]);
  spotlight ??= celebLatest.find((s) => !shown.has(s.id)) ?? celebLatest[0];

  const more = latest.slice(5).filter((s) => s.id !== spotlight?.id).slice(0, 3);
  const [moreLead, ...moreList] = more;
  const techTiles = techLatest.slice(0, 4);

  const topics = topicCats.filter((t) => t.category);
  const covers = await getCategoryCovers(topics.map((t) => t.category!.id));

  return (
    <>
      <h1 className="visually-hidden">{site.name}</h1>

      <section className="shell opening" aria-labelledby="opening-title">
        <div className="section-heading">
          <h2 id="opening-title">Editor’s Picks</h2>
        </div>
        <CoverCollection stories={cover} timeZone={tz} />
      </section>

      <Toolkit timeZone={tz} />

      <div className="shell editorial-layout">
        <LatestBrowse sets={browseSets} timeZone={tz} />

        {spotlight && <Spotlight story={spotlight} label={home.spotlightId ? home.spotlightLabel : "Star Spotlight"} />}
      </div>

      {topics.length > 0 && (
        <section className="topics" id="topics" aria-labelledby="topics-title">
          <div className="shell">
            <div className="section-heading">
              <h2 id="topics-title">Explore by Topic</h2>
            </div>
            <ul className="topic-grid">
              {topics.map((t) => {
                const image = covers.get(t.category!.id) ?? null;
                return (
                  <li key={t.slug}>
                    <Link className="topic-link" data-topic={t.key} href={`/category/${t.slug}/`}>
                      <StoryImage story={{ id: t.category!.id, image }} />
                      <span>{t.category!.name}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}

      {moreLead && (
        <section className="shell section hot" aria-labelledby="hot-title">
          <div className="section-heading">
            <h2 id="hot-title">More to Read</h2>
          </div>
          <div className="hot-grid">
            <ArticleCard story={moreLead} variant="weekly" timeZone={tz} />
            <div className="hot-list">
              {moreList.map((s) => (
                <ArticleCard key={s.id} story={s} variant="compact" timeZone={tz} />
              ))}
            </div>
          </div>
        </section>
      )}

      {techTiles.length >= 2 && (
        <section className="shell section trending" aria-labelledby="trending-title">
          <div className="section-heading">
            <h2 id="trending-title">Tech Trends</h2>
            <Link className="button button-outline" href="/category/tech-trends/">
              View tech trends
            </Link>
          </div>
          <div className="trending-grid">
            {techTiles.map((s) => (
              <ArticleCard key={s.id} story={s} variant="tile" timeZone={tz} showDate={false} />
            ))}
          </div>
        </section>
      )}
    </>
  );
}

function Spotlight({ story, label }: { story: StoryCard; label: string }) {
  const [name, sub] = splitTitle(story.title);
  return (
    <aside className="spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight-visual">
        <StoryImage story={story} />
      </div>
      <div className="spotlight-copy">
        <p className="spotlight-label">{label}</p>
        <h2 id="spotlight-title">
          {name} {sub && <span>{sub}</span>}
        </h2>
        {story.excerpt && <p>{story.excerpt}</p>}
        <div className="spotlight-actions">
          <Link href={`/${story.slug}/`} className="button button-dark">
            Read full profile
          </Link>
          <SaveButton story={toSaved(story)} />
        </div>
      </div>
    </aside>
  );
}
