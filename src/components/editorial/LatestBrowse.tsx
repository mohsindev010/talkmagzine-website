"use client";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import type { StoryCard } from "@/lib/content/queries";
import { formatDate, isoDate } from "@/lib/format";
import { SaveButton } from "@/components/reader/SaveButton";
import { StoryImage, toSaved } from "./ArticleCard";

/** One filter tab. `href` is the full listing for that topic; the "Latest" set has none. */
export type BrowseSet = { label: string; stories: StoryCard[]; href?: string };

/** Day and short month in the editorial timezone, for the timeline's date stamp. */
function stamp(d: Date, timeZone: string) {
  const part = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { ...o, timeZone }).format(d);
  return { day: part({ day: "2-digit" }), month: part({ month: "short" }) };
}

/**
 * "Latest Articles", redesigned at the owner's request (2026-12-07): a lead story with its summary,
 * a dated timeline of the next stories, and the spotlight (`aside`) beside them on wide screens and
 * below them on narrower ones. Every set is loaded on the server; the filters only switch between them.
 */
export function LatestBrowse({ sets, timeZone, aside }: { sets: BrowseSet[]; timeZone: string; aside?: ReactNode }) {
  const [active, setActive] = useState(0);
  const set = sets[active];
  const [lead, ...rest] = set.stories;
  // Inside a topic, every story has that topic, so the label would only repeat.
  const showCategory = !set.href;

  return (
    <section className="shell latest" id="browse" aria-labelledby="browse-title">
      <div className="section-heading">
        <h2 id="browse-title">Latest Articles</h2>
        {sets.length > 1 && (
          <div className="filters" role="group" aria-label="Filter stories by topic">
            {sets.map((s, i) => (
              <button key={s.label} type="button" className="filter" aria-pressed={i === active} onClick={() => setActive(i)}>
                {s.label}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className={`latest-grid${aside ? " latest-grid--aside" : ""}`}>
        <div className="latest-main" key={active}>
          {lead && (
            <article className="latest-lead">
              <Link className="latest-lead-link" href={`/${lead.slug}/`}>
                <div className="latest-lead-image">
                  <StoryImage story={lead} />
                </div>
                <div className="latest-lead-copy">
                  {lead.category && <span className="category">{lead.category.name}</span>}
                  <h3>{lead.title}</h3>
                  {lead.excerpt && <p className="latest-lead-excerpt">{lead.excerpt}</p>}
                  <p className="article-meta">
                    {lead.authorName && <span>{lead.authorName}</span>}
                    <time dateTime={isoDate(lead.publishedAt)}>{formatDate(lead.publishedAt, timeZone)}</time>
                  </p>
                  <span className="button button-dark latest-lead-read">Read the story</span>
                </div>
              </Link>
              <SaveButton story={toSaved(lead)} />
            </article>
          )}

          {rest.length > 0 && (
            <ol className="latest-list">
              {rest.map((s) => {
                const d = stamp(s.publishedAt, timeZone);
                return (
                  <li key={s.id} className="latest-item">
                    <Link className="latest-item-link" href={`/${s.slug}/`}>
                      <time className="latest-date" dateTime={isoDate(s.publishedAt)} aria-label={formatDate(s.publishedAt, timeZone)}>
                        <span>{d.day}</span>
                        {d.month}
                      </time>
                      <div className="latest-item-copy">
                        {showCategory && s.category && <span className="category">{s.category.name}</span>}
                        <h3>{s.title}</h3>
                        {s.authorName && <p className="latest-item-author">By {s.authorName}</p>}
                      </div>
                      <div className="latest-item-image">
                        <StoryImage story={s} />
                      </div>
                    </Link>
                    <SaveButton story={toSaved(s)} />
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {aside}
      </div>

      {set.href && (
        <p className="latest-more">
          <Link className="button button-outline" href={set.href}>
            See all {set.label}
          </Link>
        </p>
      )}
    </section>
  );
}
