import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // WordPress URLs end in "/", and existing links and backlinks use that form.
  trailingSlash: true,
  // Off for now: pages read the CMS database at request time, so publishing and
  // withdrawing take effect immediately and missing content returns a real 404.
  // Tag-based caching is added once the publish/withdraw invalidation hooks exist.
  cacheComponents: false,
  async redirects() {
    // As on the old Yoast site: crawlers that guess /sitemap.xml land on the sitemap index.
    return [{ source: "/sitemap.xml", destination: "/sitemap_index.xml", permanent: true }];
  },
  experimental: {
    // CMS image uploads go through server actions (10 MB per file, several at once).
    serverActions: { bodySizeLimit: "40mb" },
  },
};

export default nextConfig;
