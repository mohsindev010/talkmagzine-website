/**
 * Allowlisted rich-text handling shared by the importer and the CMS editor.
 * Anything outside the allowlist is stripped, and reported by `findUnsupported`
 * so the importer can log it instead of silently dropping content.
 */
import sanitizeHtml from "sanitize-html";
import { decode } from "html-entities";

const ALLOWED_TAGS = [
  "p", "h2", "h3", "h4", "h5", "h6", "ul", "ol", "li", "blockquote", "figure", "figcaption",
  "img", "a", "strong", "b", "em", "i", "u", "s", "sub", "sup", "br", "hr", "code", "pre",
  "table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption", "span", "mark", "iframe", "div", "details", "summary",
];

// www.google.com is allowed for Google Maps embeds found in two migrated articles.
const EMBED_HOSTS = ["www.youtube.com", "youtube.com", "www.youtube-nocookie.com", "player.vimeo.com", "www.google.com"];

export function sanitizeBody(html: string, opts: { siteOrigin?: string } = {}): string {
  const siteOrigin = opts.siteOrigin?.replace(/\/+$/, "");
  return sanitizeHtml(html, {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      a: ["href", "title", "rel", "target"],
      img: ["src", "alt", "width", "height", "loading", "data-legacy-src"],
      iframe: ["src", "title", "width", "height", "allow", "allowfullscreen"],
      th: ["colspan", "rowspan", "scope"],
      td: ["colspan", "rowspan"],
      h2: ["id"], h3: ["id"], h4: ["id"],
      div: ["data-tool"],
    },
    allowedSchemes: ["http", "https", "mailto", "tel"],
    allowedIframeHostnames: EMBED_HOSTS,
    // A bare <h1> inside a body would create a second H1 on the article page.
    transformTags: {
      h1: "h2",
      a: (tagName, attribs) => {
        const out = { ...attribs };
        if (out.href && siteOrigin) {
          // Internal links become root-relative so they survive domain/staging changes.
          for (const origin of [siteOrigin, siteOrigin.replace("https://", "http://"), siteOrigin.replace("://", "://www.")]) {
            if (out.href.startsWith(origin + "/") || out.href === origin) {
              out.href = out.href.slice(origin.length) || "/";
            }
          }
        }
        const external = /^https?:\/\//i.test(out.href ?? "");
        if (external) {
          out.rel = Array.from(new Set([...(out.rel ?? "").split(/\s+/).filter(Boolean), "noopener"])).join(" ");
        } else {
          delete out.target;
        }
        return { tagName, attribs: out };
      },
    },
    exclusiveFilter: (frame) =>
      // Drop empty paragraphs left behind by the block editor.
      frame.tag === "p" && !frame.text.trim() && !frame.mediaChildren?.length,
  })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function htmlToText(html: string): string {
  return decode(sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }))
    .replace(/\s+/g, " ")
    .trim();
}

export function decodeText(s: string | null | undefined): string {
  return decode(s ?? "").replace(/\s+/g, " ").trim();
}

/** Lists structures in raw source HTML that the allowlist would remove. */
export function findUnsupported(html: string): string[] {
  const found = new Set<string>();
  const tagRe = /<\s*([a-zA-Z0-9-]+)/g;
  let m: RegExpExecArray | null;
  const allowed = new Set([...ALLOWED_TAGS, "h1"]);
  while ((m = tagRe.exec(html))) {
    const tag = m[1].toLowerCase();
    if (!allowed.has(tag)) found.add(`tag:<${tag}>`);
  }
  for (const sc of html.matchAll(/\[([a-z_][a-z0-9_-]*)(\s[^\]]*)?\]/gi)) {
    // WordPress shortcodes such as [gallery] or [contact-form-7 ...]
    if (/^[ivxlc]+$/i.test(sc[1])) continue; // roman-numeral footnote markers, not shortcodes
    found.add(`shortcode:[${sc[1]}]`);
  }
  for (const ifr of html.matchAll(/<iframe[^>]*src=["']([^"']+)/gi)) {
    try {
      const host = new URL(ifr[1]).hostname;
      if (!EMBED_HOSTS.includes(host)) found.add(`embed:${host}`);
    } catch {
      found.add("embed:invalid-url");
    }
  }
  return [...found];
}

export function readingMinutes(text: string, wordsPerMinute = 225): number {
  const words = text ? text.split(/\s+/).length : 0;
  return Math.max(1, Math.round(words / wordsPerMinute));
}

export function slugify(s: string): string {
  return decode(s)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Adds stable unique ids to h2-h4 and returns the outline for the table of contents.
 * Generated ids get `prefix` (the article page uses "section-", as the design does) so
 * they cannot clash with ids the page itself uses, such as "main" or "top".
 */
export function addHeadingIds(
  html: string,
  opts: { prefix?: string } = {},
): { html: string; outline: { id: string; text: string; level: number }[] } {
  const prefix = opts.prefix ?? "";
  const used = new Map<string, number>();
  const outline: { id: string; text: string; level: number }[] = [];
  const out = html.replace(/<h([234])([^>]*)>([\s\S]*?)<\/h\1>/g, (_all, level: string, attrs: string, inner: string) => {
    const text = htmlToText(inner);
    // An empty heading left over from the WordPress editor would show as a bare section bar and gap.
    if (!text && !/<img\b/i.test(inner)) return "";
    const existing = /\sid="([^"]+)"/.exec(attrs)?.[1];
    let id = existing || `${prefix}${slugify(text) || "section"}`;
    const n = used.get(id) ?? 0;
    used.set(id, n + 1);
    if (n > 0) id = `${id}-${n + 1}`;
    outline.push({ id, text, level: Number(level) });
    const cleanAttrs = attrs.replace(/\sid="[^"]*"/, "");
    return `<h${level} id="${id}"${cleanAttrs}>${inner}</h${level}>`;
  });
  return { html: out, outline };
}
