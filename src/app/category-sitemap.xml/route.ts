import { sitemapResponse } from "@/lib/seo/data";

export const dynamic = "force-dynamic";

/** Category pages that hold at least one story. Listed in /sitemap_index.xml. */
export const GET = () => sitemapResponse("category-sitemap.xml");
