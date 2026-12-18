import { sitemapResponse } from "@/lib/seo/data";

export const dynamic = "force-dynamic";

/** Articles, with their featured images. Listed in /sitemap_index.xml. */
export const GET = () => sitemapResponse("post-sitemap.xml");
