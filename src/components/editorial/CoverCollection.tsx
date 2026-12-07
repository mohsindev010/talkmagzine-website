"use client";
import Link from "next/link";
import { useState } from "react";
import type { StoryCard } from "@/lib/content/queries";
import { formatDate, isoDate } from "@/lib/format";
import { SaveButton } from "@/components/reader/SaveButton";
import { StoryImage, toSaved } from "./ArticleCard";

/** Short label for a cover chip: the part before a colon or dash, trimmed to a few words. */
function shortName(title: string): string {
  const head = title.split(/[:—–|]/)[0].trim();
  const words = head.split(/\s+/);
  return words.length <= 4 ? head : `${words.slice(0, 3).join(" ")}…`;
}

/** "Editor's Picks" cover: one featured story with previews either side and chips to switch. */
export function CoverCollection({ stories, timeZone }: { stories: StoryCard[]; timeZone: string }) {
  const [index, setIndex] = useState(0);
  const count = stories.length;
  const story = stories[index];
  const prev = count > 1 ? stories[(index - 1 + count) % count] : null;
  const next = count > 1 ? stories[(index + 1) % count] : null;
  const select = (story: StoryCard) => setIndex(stories.indexOf(story));

  return (
    <div className="cover-collection">
      <div className="cover-stage">
        {prev && (
          <button
            className="cover-preview cover-preview-left"
            type="button"
            aria-controls="opening-feature"
            aria-label={`Feature ${prev.title}`}
            onClick={() => select(prev)}
          >
            <StoryImage story={prev} />
            <span>{shortName(prev.title)}</span>
          </button>
        )}
        <article
          className="cover-feature"
          id="opening-feature"
          key={story.id}
          data-length={story.title.length > 52 ? "long" : undefined}
        >
          <Link className="cover-feature-link" href={`/${story.slug}/`}>
            <div className="cover-art">
              <StoryImage story={story} priority={index === 0} />
            </div>
            <div className="cover-copy">
              {story.category && <span className="cover-category">{story.category.name}</span>}
              <h3>{story.title}</h3>
              <p className="article-meta">
                {story.authorName && <span>{story.authorName}</span>}
                <time dateTime={isoDate(story.publishedAt)}>{formatDate(story.publishedAt, timeZone)}</time>
              </p>
              <span className="cover-read">Read the story</span>
            </div>
          </Link>
          <SaveButton story={toSaved(story)} />
        </article>
        {next && (
          <button
            className="cover-preview cover-preview-right"
            type="button"
            aria-controls="opening-feature"
            aria-label={`Feature ${next.title}`}
            onClick={() => select(next)}
          >
            <StoryImage story={next} />
            <span>{shortName(next.title)}</span>
          </button>
        )}
      </div>
      {count > 1 && (
        <div className="cover-options" role="group" aria-label="Choose a featured story">
          {stories.map((s, i) => (
            <button
              key={s.id}
              className="cover-option"
              type="button"
              aria-controls="opening-feature"
              aria-label={`Feature ${s.title}`}
              aria-pressed={i === index}
              onClick={() => setIndex(i)}
            >
              <StoryImage story={s} />
              <span>{shortName(s.title)}</span>
            </button>
          ))}
        </div>
      )}
      <p className="visually-hidden" aria-live="polite">
        {story.title}
      </p>
    </div>
  );
}
