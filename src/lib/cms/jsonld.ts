/**
 * Validates JSON-LD typed into the Schema tab. Accepts one object or an array of objects,
 * each with an "@type". Returns the objects (as an array) or a message saying what is wrong.
 */
export type JsonLdCheck = { ok: true; value: Record<string, unknown>[] | null } | { ok: false; error: string };

export function checkJsonLd(text: string): JsonLdCheck {
  const src = text.trim();
  if (!src) return { ok: true, value: null };
  // People often paste the whole <script> tag; accept that and use what is inside.
  const inner = src.replace(/^<script[^>]*>/i, "").replace(/<\/script>\s*$/i, "").trim();
  let parsed: unknown;
  try {
    parsed = JSON.parse(inner);
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return { ok: false, error: `Not valid JSON: ${msg}` };
  }
  const items = Array.isArray(parsed) ? parsed : [parsed];
  if (!items.length) return { ok: false, error: "The list is empty." };
  for (const [i, item] of items.entries()) {
    const label = items.length > 1 ? `Item ${i + 1}` : "The schema";
    if (!item || typeof item !== "object" || Array.isArray(item)) return { ok: false, error: `${label} must be a JSON object { … }.` };
    const graph = (item as Record<string, unknown>)["@graph"];
    if (!("@type" in item) && !Array.isArray(graph)) return { ok: false, error: `${label} needs an "@type", for example "FAQPage" or "HowTo".` };
  }
  return { ok: true, value: items as Record<string, unknown>[] };
}

/** Serialises JSON-LD for a <script> tag; "<" is escaped so the content can never close the tag. */
export function jsonLdScript(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
