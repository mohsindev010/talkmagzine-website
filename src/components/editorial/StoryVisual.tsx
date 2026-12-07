import type { StoryCard } from "@/lib/content/queries";

/**
 * The story's image, or a typographic cover when no image file exists yet
 * (images are migrated later). The placeholder is decorative: the linked
 * headline beside it carries the meaning, so it is hidden from assistive tech.
 */
export function StoryVisual({
  story,
  size = "md",
  priority = false,
}: {
  story: Pick<StoryCard, "id" | "image" | "category" | "title">;
  size?: "sm" | "md" | "lg";
  priority?: boolean;
}) {
  if (story.image) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- switch to next/image once durable media storage is configured
      <img
        className={`visual visual--${size}`}
        src={story.image.url}
        alt=""
        width={story.image.width ?? undefined}
        height={story.image.height ?? undefined}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : undefined}
      />
    );
  }
  // Stable visual variety per story, without inventing imagery.
  const tone = (["ink", "accent", "paper"] as const)[story.id % 3];
  return (
    <div className={`visual visual--${size} visual--placeholder visual--${tone}`} aria-hidden="true">
      <span className="visual__mark">TT</span>
    </div>
  );
}

