import Link from "next/link";
import type { ReactNode } from "react";
import { permanentRedirect } from "next/navigation";
import {
  getCardsByIds,
  getCategoryBySlug,
  getCategoryCovers,
  getLatest,
  type StoryCard,
} from "@/lib/content/queries";
import { getHomepageSettings, getSiteSettings } from "@/lib/content/settings";
import { StoryImage, toSaved } from "@/components/editorial/ArticleCard";
import { formatDate, isoDate } from "@/lib/format";
import { CoverCollection } from "@/components/editorial/CoverCollection";
import {
  LatestBrowse,
  type BrowseSet,
} from "@/components/editorial/LatestBrowse";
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
export default async function HomePage({ searchParams }: PageProps<"/">) {
  // WordPress search links (/?s=term) keep working: they go to the search page.
  const legacySearch = (await searchParams).s;
  if (typeof legacySearch === "string" && legacySearch.trim())
    permanentRedirect(`/search/?q=${encodeURIComponent(legacySearch.trim())}`);

  const [home, site] = await Promise.all([
    getHomepageSettings(),
    getSiteSettings(),
  ]);
  const tz = site.editorialTimezone;

  const [celebs, tech, topicCats] = await Promise.all([
    getCategoryBySlug("celebrity-bios"),
    getCategoryBySlug("tech-trends"),
    Promise.all(
      TOPICS.map(async (t) => ({
        ...t,
        category: await getCategoryBySlug(t.slug),
      })),
    ),
  ]);

  const [picked, latest, celebLatest, techLatest] = await Promise.all([
    getCardsByIds(
      home.editorsPickIds.length ? home.editorsPickIds : home.featuredIds,
    ),
    getLatest({ limit: 10 }),
    celebs
      ? getLatest({ limit: 6, categoryId: celebs.id })
      : Promise.resolve([]),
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

  const browseSets: BrowseSet[] = [
    { label: "Latest", stories: latest.slice(0, 5) },
  ];
  if (celebLatest.length >= 2)
    browseSets.push({
      label: "Celebrity Bios",
      stories: celebLatest.slice(0, 5),
      href: "/category/celebrity-bios/",
    });
  if (techLatest.length >= 2)
    browseSets.push({
      label: "Tech Trends",
      stories: techLatest.slice(0, 5),
      href: "/category/tech-trends/",
    });

  const shown = new Set([...cover, ...latest.slice(0, 5)].map((s) => s.id));
  let spotlight: StoryCard | undefined;
  if (home.spotlightId) [spotlight] = await getCardsByIds([home.spotlightId]);
  spotlight ??= celebLatest.find((s) => !shown.has(s.id)) ?? celebLatest[0];

  const more = latest
    .slice(5)
    .filter((s) => s.id !== spotlight?.id)
    .slice(0, 4);
  const [moreLead, ...moreList] = more;
  const [techLead, ...techRest] = techLatest.slice(0, 4);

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

      <LatestBrowse
        sets={browseSets}
        timeZone={tz}
        aside={
          spotlight && (
            <Spotlight
              story={spotlight}
              label={home.spotlightId ? home.spotlightLabel : "Star Spotlight"}
            />
          )
        }
      />

      {topics.length > 0 && (
        <section
          className="ed-topics"
          id="topics"
          aria-labelledby="topics-title"
        >
          <div className="shell">
            <SectionHead id="topics-title" title="Explore by Topic" />
            <ol className="ed-topic-row">
              {topics.map((t, i) => {
                const image = covers.get(t.category!.id) ?? null;
                return (
                  <li key={t.slug}>
                    <Link
                      className="ed-topic"
                      data-topic={t.key}
                      href={`/category/${t.slug}/`}
                    >
                      <span className="ed-topic-img">
                        <StoryImage story={{ id: t.category!.id, image }} />
                      </span>
                      <span className="ed-topic-label">
                        <span className="ed-topic-num" aria-hidden="true">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <span className="ed-topic-name">
                          {t.category!.name}
                        </span>
                        <span className="ed-arrow" aria-hidden="true">
                          ↗
                        </span>
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>
      )}

      {moreLead && (
        <section className="shell section ed-read" aria-labelledby="hot-title">
          <SectionHead id="hot-title" title="More to Read" />
          <div className="ed-read-grid">
            <article className="ed-lead">
              <Link className="ed-lead-link" href={`/${moreLead.slug}/`}>
                <span className="ed-lead-img">
                  <StoryImage story={moreLead} />
                </span>
                {moreLead.category && (
                  <span className="ed-kicker">{moreLead.category.name}</span>
                )}
                <h3>{moreLead.title}</h3>
                {moreLead.excerpt && (
                  <p className="ed-excerpt">{moreLead.excerpt}</p>
                )}
                <StoryMeta story={moreLead} timeZone={tz} withDate />
              </Link>
              <SaveButton story={toSaved(moreLead)} />
            </article>
            <div className="ed-read-list">
              {moreList.map((s) => (
                <article className="ed-row" key={s.id}>
                  <div className="ed-row-inner">
                    <Link className="ed-row-link" href={`/${s.slug}/`}>
                      <span className="ed-row-img">
                        <StoryImage story={s} />
                      </span>
                      <span className="ed-row-copy">
                        {s.category && (
                          <span className="ed-kicker">{s.category.name}</span>
                        )}
                        <h3>{s.title}</h3>
                        {s.excerpt && <p className="ed-excerpt">{s.excerpt}</p>}
                        <StoryMeta story={s} timeZone={tz} />
                      </span>
                    </Link>
                    <SaveButton story={toSaved(s)} />
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>
      )}

      {techLead && (
        <section
          className="shell section ed-tech"
          aria-labelledby="trending-title"
        >
          <div className="ed-tech-panel">
            <SectionHead
              id="trending-title"
              title="Tech Trends"
              link={{
                href: "/category/tech-trends/",
                label: "View tech trends",
              }}
            />
            <article className="ed-tech-lead">
              <Link className="ed-tech-lead-link" href={`/${techLead.slug}/`}>
                <span className="ed-tech-lead-img">
                  <StoryImage story={techLead} />
                </span>
                <span className="ed-tech-lead-copy">
                  {techLead.category && (
                    <span className="ed-kicker">{techLead.category.name}</span>
                  )}
                  <h3>{techLead.title}</h3>
                  {techLead.excerpt && (
                    <p className="ed-excerpt">{techLead.excerpt}</p>
                  )}
                  <StoryMeta story={techLead} timeZone={tz} />
                </span>
              </Link>
              <SaveButton story={toSaved(techLead)} />
            </article>
            {techRest.length > 0 && (
              <div className="ed-tech-list">
                {techRest.map((s) => (
                  <article className="ed-tech-row" key={s.id}>
                    <Link className="ed-tech-row-link" href={`/${s.slug}/`}>
                      <span className="ed-tech-row-img">
                        <StoryImage story={s} />
                      </span>
                      <span className="ed-tech-row-copy">
                        <h3>{s.title}</h3>
                        <StoryMeta story={s} timeZone={tz} minutesOnly />
                      </span>
                    </Link>
                  </article>
                ))}
              </div>
            )}
          </div>
        </section>
      )}
    </>
  );
}

/** Serif section title with the amber dash, and an optional italic "label →" link on the right. */
function SectionHead({
  id,
  title,
  link,
}: {
  id: string;
  title: string;
  link?: { href: string; label: string };
}) {
  return (
    <div className="ed-head">
      <h2 id={id}>{title}</h2>
      {link && (
        <Link className="ed-more" href={link.href}>
          {link.label} <span aria-hidden="true">→</span>
        </Link>
      )}
    </div>
  );
}

/** "Author · date · N min read", trimmed to what each slot in the design shows. */
function StoryMeta({
  story,
  timeZone,
  withDate = false,
  minutesOnly = false,
}: {
  story: StoryCard;
  timeZone: string;
  withDate?: boolean;
  minutesOnly?: boolean;
}) {
  const parts: ReactNode[] = [];
  if (!minutesOnly && story.authorName)
    parts.push(
      <span key="a" className="ed-author">
        {story.authorName}
      </span>,
    );
  if (withDate)
    parts.push(
      <time key="d" dateTime={isoDate(story.publishedAt)}>
        {formatDate(story.publishedAt, timeZone)}
      </time>,
    );
  if (story.readingMinutes)
    parts.push(<span key="m">{story.readingMinutes} min read</span>);
  if (!parts.length) return null;
  return <p className="ed-meta">{parts}</p>;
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
          {name}
          {sub && (
            <>
              : <span>{sub}</span>
            </>
          )}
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
