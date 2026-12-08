import "server-only";
import { env } from "@/lib/env";
import { normalizeCelebrity, rankMatches, type Celebrity, type RawCelebrity } from "./celebrity";

/**
 * Server-side API Ninjas lookup. The key stays on the server (the old site
 * printed it in every page). Results are cached in memory: a day for hits, an
 * hour for misses, so repeated searches for the same star don't spend quota.
 */
export type LookupResult =
  | { ok: true; people: Celebrity[] }
  | { ok: false; error: "not-configured" | "unavailable" | "invalid-name" };

const HIT_TTL = 24 * 60 * 60 * 1000;
const MISS_TTL = 60 * 60 * 1000;
const MAX_ENTRIES = 500;
const cache = new Map<string, { at: number; people: Celebrity[] }>();

export function celebrityLookupConfigured(): boolean {
  return !!env.API_NINJAS_KEY;
}

export async function lookupCelebrity(rawName: string): Promise<LookupResult> {
  const name = rawName.replace(/\s+/g, " ").trim();
  if (name.length < 2 || name.length > 60) return { ok: false, error: "invalid-name" };
  if (!env.API_NINJAS_KEY) return { ok: false, error: "not-configured" };

  const key = name.toLowerCase();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < (hit.people.length ? HIT_TTL : MISS_TTL)) return { ok: true, people: hit.people };

  try {
    const res = await fetch(`https://api.api-ninjas.com/v1/celebrity?name=${encodeURIComponent(name)}`, {
      headers: { "X-Api-Key": env.API_NINJAS_KEY },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (!res.ok) {
      console.error("celebrity lookup failed", res.status);
      return { ok: false, error: "unavailable" };
    }
    const data = (await res.json()) as unknown;
    const people = rankMatches(
      name,
      (Array.isArray(data) ? (data as RawCelebrity[]) : []).map((r) => normalizeCelebrity(r)).filter((c): c is Celebrity => c !== null),
    ).slice(0, 5);
    if (cache.size >= MAX_ENTRIES) cache.delete(cache.keys().next().value as string);
    cache.set(key, { at: Date.now(), people });
    return { ok: true, people };
  } catch (err) {
    console.error("celebrity lookup error", err);
    return { ok: false, error: "unavailable" };
  }
}
