import Link from "next/link";
import type { StoryCard as Story } from "@/lib/content/queries";
import { formatDate, isoDate } from "@/lib/format";
import { StoryVisual } from "./StoryVisual";
import { StoryCard } from "./StoryCard";

/** Cover-style lead story with up to three secondary stories beside it. */
export function FeaturedCover({ lead, secondary, timeZone }: { lead: Story; secondary: Story[]; timeZone: string }) {
  return (
    <section className="cover" aria-labelledby="cover-heading">
      <article className="cover__lead">
        <Link href={`/${lead.slug}/`} className="cover__media" tabIndex={-1} aria-hidden="true">
          <StoryVisual story={lead} size="lg" priority />
        </Link>
        <div className="cover__text">
          {lead.category && (
            <Link href={`/category/${lead.category.slug}/`} className="kicker kicker--on-dark">
              {lead.category.name}
            </Link>
          )}
          <h2 id="cover-heading" className="cover__title">
            <Link href={`/${lead.slug}/`}>{lead.title}</Link>
          </h2>
          {lead.excerpt && <p className="cover__deck">{lead.excerpt}</p>}
          <p className="meta meta--on-dark">
            {lead.authorName && <span>By {lead.authorName}</span>}
            {lead.authorName && <span aria-hidden="true"> · </span>}
            <time dateTime={isoDate(lead.publishedAt)}>{formatDate(lead.publishedAt, timeZone)}</time>
            <span aria-hidden="true"> · </span>
            <span>{lead.readingMinutes} min read</span>
          </p>
        </div>
      </article>
      {secondary.length > 0 && (
        <div className="cover__side">
          {secondary.map((s) => (
            <StoryCard key={s.id} story={s} variant="row" timeZone={timeZone} />
          ))}
        </div>
      )}
    </section>
  );
}
