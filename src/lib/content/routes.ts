/**
 * Route registry rules. Root-level paths (/{slug}/) are shared by articles and pages,
 * so every one of them is registered in the `routes` table, whose primary key
 * rejects collisions. System and tool paths are reserved first and always win.
 */

/** First path segments owned by the application itself. Nothing in the CMS may claim them. */
export const RESERVED_SEGMENTS = [
  "admin", "api", "uploads", "category", "author", "tag", "topic", "search", "tools", "feed",
  "page", "wp-admin", "wp-content", "wp-json", "wp-includes", "_next",
  "sitemap.xml", "sitemap_index.xml", "post-sitemap.xml", "page-sitemap.xml", "category-sitemap.xml",
  "robots.txt", "llms.txt", "rss.xml", "favicon.ico", "ads.txt",
] as const;

/** Tool routes keep their existing WordPress URLs. Their intro copy can still live in a CMS page. */
export const TOOL_PATHS = ["/celebrity-age-calculator/", "/celebrity-net-worth-calculator/"] as const;

/** Lowercase, decoded, single leading and trailing slash, no query or fragment. */
export function normalizePath(input: string): string {
  let p = input.trim();
  try {
    if (/^https?:\/\//i.test(p)) p = new URL(p).pathname;
  } catch {
    /* treat as path */
  }
  p = p.split(/[?#]/)[0];
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep raw */
  }
  p = "/" + p.toLowerCase().replace(/^\/+|\/+$/g, "");
  return p === "/" ? "/" : p + "/";
}

export function articlePath(slug: string): string {
  return `/${slug}/`;
}

export function isReservedPath(path: string): boolean {
  const first = normalizePath(path).split("/")[1];
  return (RESERVED_SEGMENTS as readonly string[]).includes(first) || (TOOL_PATHS as readonly string[]).includes(normalizePath(path));
}

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Validates a root-level article/page slug before it is saved. Returns an error message or null. */
export function validateRootSlug(slug: string): string | null {
  if (!SLUG_RE.test(slug)) return "Use lowercase letters, numbers and single hyphens only.";
  if (isReservedPath(`/${slug}/`)) return `"${slug}" is reserved by the website and cannot be used.`;
  return null;
}
