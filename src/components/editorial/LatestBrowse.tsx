"use client";
import { useState } from "react";
import type { StoryCard } from "@/lib/content/queries";
import { ArticleCard } from "./ArticleCard";

export type BrowseSet = { label: string; stories: StoryCard[] };

/** "Latest Articles" with topic filters. Every set is loaded on the server; filtering only switches between them. */
export function LatestBrowse({ sets, timeZone }: { sets: BrowseSet[]; timeZone: string }) {
  const [active, setActive] = useState(0);
  const [lead, ...rest] = sets[active].stories;

  return (
    <section className="browse" id="browse" aria-labelledby="browse-title">
      <div className="section-heading">
        <h2 id="browse-title">Latest Articles</h2>
        {sets.length > 1 && (
          <div className="filters" role="group" aria-label="Filter stories by topic">
            {sets.map((set, i) => (
              <button key={set.label} type="button" className="filter" aria-pressed={i === active} onClick={() => setActive(i)}>
                {set.label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="browse-layout" key={active}>
        {lead && <ArticleCard story={lead} variant="featured" timeZone={timeZone} />}
        <div className="browse-list">
          {rest.map((s) => (
            <ArticleCard key={s.id} story={s} variant="row" timeZone={timeZone} />
          ))}
        </div>
      </div>
    </section>
  );
}
