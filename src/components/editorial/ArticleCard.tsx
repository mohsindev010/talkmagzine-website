import Link from "next/link";
import type { StoryCard } from "@/lib/content/queries";
import { formatDate, isoDate } from "@/lib/format";
import { SaveButton } from "@/components/reader/SaveButton";

export type CardVariant = "featured" | "row" | "weekly" | "compact" | "tile" | "related";

/** Story card in the approved design's markup. Safe to render from server or client components. */
export function ArticleCard({
  story,
  variant,
  timeZone,
  showDate = true,
  imageLoading = "lazy",
}: {
  story: StoryCard;
  variant: CardVariant;
  timeZone: string;
  showDate?: boolean;
  imageLoading?: "lazy" | "eager";
}) {
  return (
    <article className={`article article-${variant}`}>
      <Link className="article-link" href={`/${story.slug}/`}>
        <div className="article-image">
          <StoryImage story={story} loading={imageLoading} />
        </div>
        <div className="article-copy">
          {story.category && <span className="category">{story.category.name}</span>}
          <h3>{story.title}</h3>
          {showDate && (
            <p className="article-meta">
              {/* The article page's related list shows the date only. */}
              {story.authorName && variant !== "related" && <span>{story.authorName}</span>}
              <time dateTime={isoDate(story.publishedAt)}>{formatDate(story.publishedAt, timeZone)}</time>
            </p>
          )}
        </div>
      </Link>
      <SaveButton story={toSaved(story)} />
    </article>
  );
}

export function StoryImage({ story, loading = "lazy", priority = false }: { story: Pick<StoryCard, "image" | "id">; loading?: "lazy" | "eager"; priority?: boolean }) {
  if (!story.image) {
    // No image yet: a quiet branded block in the same slot, hidden from assistive tech.
    return <span className={`image-placeholder image-placeholder--${story.id % 3}`} aria-hidden="true" />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- switch to next/image once media is on durable storage
    <img
      src={story.image.url}
      // No width/height attributes: the design sizes every image slot in CSS (aspect-ratio + object-fit).
      alt=""
      loading={priority ? "eager" : loading}
      decoding="async"
      fetchPriority={priority ? "high" : undefined}
    />
  );
}

export function toSaved(story: StoryCard) {
  return {
    id: story.id,
    slug: story.slug,
    title: story.title,
    category: story.category?.name ?? null,
    image: story.image?.url ?? null,
  };
}
