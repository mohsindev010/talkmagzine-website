import { sitemapResponse } from "@/lib/seo/data";

export const dynamic = "force-dynamic";

/** The homepage, the tool pages and the CMS pages. Listed in /sitemap_index.xml. */
export const GET = () => sitemapResponse("page-sitemap.xml");
