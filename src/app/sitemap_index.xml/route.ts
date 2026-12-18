import { sitemapIndexResponse } from "@/lib/seo/data";

// Read from the CMS on request, so new and withdrawn stories show up without a deploy.
export const dynamic = "force-dynamic";

/** The sitemap index submitted to search engines, at the same address the WordPress site used. */
export const GET = () => sitemapIndexResponse();
