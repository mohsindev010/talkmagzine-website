import type { MetadataRoute } from "next";
import { env } from "@/lib/env";

// Decided at request time, like the root layout's robots meta tag, so the two always agree.
export const dynamic = "force-dynamic";

/**
 * /robots.txt. On the live site every crawler (search engines and AI crawlers alike) may read
 * the public site, but not the CMS, the JSON endpoints or internal search results, and is
 * pointed at the sitemap index. Every other deployment (previews, local) turns all crawlers
 * away, matching the noindex the root layout sets there.
 */
export default function robots(): MetadataRoute.Robots {
  if (!env.ALLOW_INDEXING) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin/", "/api/", "/search/"] },
    sitemap: `${env.SITE_URL}/sitemap_index.xml`,
  };
}
