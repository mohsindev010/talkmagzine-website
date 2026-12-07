/**
 * Points <img> tags in sanitised body HTML at local copies of their images.
 * The original address is kept in data-legacy-src (allowed by the sanitiser),
 * so redirects and audits can always trace an image back to its source.
 *
 * Shared by the WordPress importer and scripts/download-article-images.ts so a
 * re-import never brings the old remote addresses back.
 */

const IMG_TAG = /<img\b[^>]*>/gi;
const SRC_ATTR = /\ssrc="([^"]*)"/i;

const decodeAttr = (v: string) => v.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const encodeAttr = (v: string) => v.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** True for addresses that already point at our own media folder. */
export const isLocalMedia = (src: string) => src.startsWith("/media/");

/** Every image address in the HTML, decoded, in document order (duplicates kept). */
export function listImageSources(html: string): string[] {
  const out: string[] = [];
  for (const tag of html.match(IMG_TAG) ?? []) {
    const m = tag.match(SRC_ATTR);
    if (m) out.push(decodeAttr(m[1]));
  }
  return out;
}

/**
 * Replaces each image address that `lookup` knows with its local copy.
 * Addresses it doesn't know are left untouched and reported in `unresolved`.
 * With includeLocal, local /media/ addresses are looked up too (used when files move).
 */
export function rewriteImageSources(
  html: string,
  lookup: (src: string) => string | undefined,
  opts: { includeLocal?: boolean } = {},
): { html: string; replaced: number; unresolved: string[] } {
  let replaced = 0;
  const unresolved: string[] = [];
  const out = html.replace(IMG_TAG, (tag) => {
    const m = tag.match(SRC_ATTR);
    if (!m) return tag;
    const src = decodeAttr(m[1]);
    // Local images are only touched when files are being reorganised (includeLocal).
    if (isLocalMedia(src) && !opts.includeLocal) return tag;
    const local = lookup(src);
    if (!local || local === src) {
      if (isLocalMedia(src)) return tag;
      unresolved.push(src);
      return tag;
    }
    replaced++;
    let next = tag.replace(SRC_ATTR, ` src="${encodeAttr(local)}"`);
    if (!isLocalMedia(src) && !/\sdata-legacy-src=/i.test(next)) next = next.replace(/^<img\b/i, `<img data-legacy-src="${encodeAttr(src)}"`);
    return next;
  });
  return { html: out, replaced, unresolved };
}
