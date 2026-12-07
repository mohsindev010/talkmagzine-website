"use client";
import { toggleSaved, useReadingList, type SavedStory } from "@/lib/reader/reading-list";

export function SaveButton({ story }: { story: SavedStory }) {
  const saved = useReadingList().some((s) => s.id === story.id);
  return (
    <button
      className="icon-button save-button"
      type="button"
      aria-pressed={saved}
      aria-label={`${saved ? "Remove saved story" : "Save story"}: ${story.title}`}
      onClick={() => toggleSaved(story)}
    >
      <span className="icon icon-bookmark" aria-hidden="true" />
    </button>
  );
}
