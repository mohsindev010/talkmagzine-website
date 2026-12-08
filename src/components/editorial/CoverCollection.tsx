"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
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

/** How long each story stays featured before the cover moves on. */
const ROTATE_MS = 6000;

/**
 * "Editor's Picks" cover: one featured story with previews either side and chips to switch.
 * It moves to the next story every few seconds, using the design's own cover transition.
 * It pauses while the reader points at it or is using it with the keyboard, while the tab
 * is hidden, and never moves for readers who ask their system for reduced motion.
 */
export function CoverCollection({ stories, timeZone }: { stories: StoryCard[]; timeZone: string }) {
  const [index, setIndex] = useState(0);
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  // Screen readers hear the new title only when the reader chose it, not on every automatic move.
  const [announce, setAnnounce] = useState(false);
  const count = stories.length;
  const story = stories[index];
  const prev = count > 1 ? stories[(index - 1 + count) % count] : null;
  const next = count > 1 ? stories[(index + 1) % count] : null;
  const choose = (i: number) => {
    setAnnounce(true);
    setIndex(i);
  };
  const select = (story: StoryCard) => choose(stories.indexOf(story));

  const paused = hovered || focused;
  useEffect(() => {
    if (count < 2 || paused) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    // Restarts whenever the story changes, so a story the reader picks gets its full time too.
    // A repeating timer, so a tick skipped while the tab is hidden doesn't stop the rotation.
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      setAnnounce(false);
      setIndex((i) => (i + 1) % count);
    }, ROTATE_MS);
    return () => window.clearInterval(timer);
  }, [index, paused, count]);

  return (
    <div
      className="cover-collection"
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false);
      }}
    >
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
              onClick={() => choose(i)}
            >
              <StoryImage story={s} />
              <span>{shortName(s.title)}</span>
            </button>
          ))}
        </div>
      )}
      <p className="visually-hidden" aria-live={announce ? "polite" : "off"}>
        {story.title}
      </p>
    </div>
  );
}
