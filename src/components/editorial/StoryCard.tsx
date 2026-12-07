import Link from "next/link";
import type { StoryCard as Story } from "@/lib/content/queries";
import { formatDate, isoDate } from "@/lib/format";
import { StoryVisual } from "./StoryVisual";

type Variant = "standard" | "row" | "compact";

export function StoryCard({
  story,
  variant = "standard",
  timeZone,
  headingLevel = 3,
  showExcerpt = false,
}: {
  story: Story;
  variant?: Variant;
  timeZone: string;
  headingLevel?: 2 | 3 | 4;
  showExcerpt?: boolean;
}) {
  const H = `h${headingLevel}` as const;
  const href = `/${story.slug}/`;
  return (
    <article className={`card card--${variant}`}>
      {variant !== "compact" && (
        <Link href={href} className="card__media" tabIndex={-1} aria-hidden="true">
          <StoryVisual story={story} size={variant === "row" ? "sm" : "md"} />
        </Link>
      )}
      <div className="card__body">
        {story.category && (
          <Link href={`/category/${story.category.slug}/`} className="kicker">
            {story.category.name}
          </Link>
        )}
        <H className="card__title">
          <Link href={href}>{story.title}</Link>
        </H>
        {showExcerpt && story.excerpt && <p className="card__excerpt">{story.excerpt}</p>}
        <p className="meta">
          <time dateTime={isoDate(story.publishedAt)}>{formatDate(story.publishedAt, timeZone)}</time>
          <span aria-hidden="true"> · </span>
          <span>{story.readingMinutes} min read</span>
        </p>
      </div>
    </article>
  );
}
