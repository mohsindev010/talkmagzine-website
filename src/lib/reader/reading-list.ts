"use client";
import { useSyncExternalStore } from "react";

/**
 * Guest reading list, saved in this browser only (roadmap §13).
 * Stories are keyed by their stable CMS id, so a later slug change still resolves.
 * If storage is blocked (private mode, disabled cookies) the list degrades to
 * "unavailable" instead of throwing.
 */
export type SavedStory = {
  id: number;
  slug: string;
  title: string;
  category: string | null;
  image: string | null;
};

const KEY = "tt-reading-list-v1";
const EVENT = "tt-reading-list";
const EMPTY: SavedStory[] = [];

let cacheRaw: string | null = null;
let cacheList: SavedStory[] = EMPTY;

function readRaw(): string | null {
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function snapshot(): SavedStory[] {
  const raw = readRaw();
  if (raw === cacheRaw) return cacheList;
  cacheRaw = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    cacheList = Array.isArray(parsed)
      ? parsed.filter((s): s is SavedStory => typeof s?.id === "number" && typeof s?.slug === "string" && typeof s?.title === "string")
      : EMPTY;
  } catch {
    cacheList = EMPTY;
  }
  return cacheList;
}

function subscribe(onChange: () => void) {
  const handler = (e: Event) => {
    if (e instanceof StorageEvent && e.key !== null && e.key !== KEY) return;
    onChange();
  };
  window.addEventListener("storage", handler); // other tabs
  window.addEventListener(EVENT, handler); // this tab
  return () => {
    window.removeEventListener("storage", handler);
    window.removeEventListener(EVENT, handler);
  };
}

export function storageAvailable(): boolean {
  try {
    const probe = "__tt_probe__";
    window.localStorage.setItem(probe, "1");
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

function write(list: SavedStory[]): boolean {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
    window.dispatchEvent(new Event(EVENT));
    return true;
  } catch {
    return false;
  }
}

export function toast(message: string) {
  window.dispatchEvent(new CustomEvent("tt-toast", { detail: message }));
}

export function toggleSaved(story: SavedStory): void {
  const list = snapshot();
  const exists = list.some((s) => s.id === story.id);
  const next = exists ? list.filter((s) => s.id !== story.id) : [story, ...list].slice(0, 100);
  if (!write(next)) {
    toast("Your browser is blocking saved stories on this device.");
    return;
  }
  toast(exists ? "Removed from your reading list" : "Saved to your reading list");
}

export function removeSaved(id: number): void {
  write(snapshot().filter((s) => s.id !== id));
}

export function useReadingList(): SavedStory[] {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY);
}
