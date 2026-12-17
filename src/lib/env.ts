import "server-only";
import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.string().url(),
  SITE_URL: z.string().url().default("http://localhost:3000"),
  // "true" or "false" to force it. Unset: indexed on Vercel's production deployment only,
  // so preview deployments and local development stay out of search engines.
  ALLOW_INDEXING: z
    .enum(["true", "false"])
    .optional()
    .transform((v) => (v === undefined ? process.env.VERCEL_ENV === "production" : v === "true")),
  APP_SECRET: z.string().min(32, "APP_SECRET must be at least 32 characters"),
  // CMS sign-in (/admin/). When either is missing the CMS stays locked and says so.
  CMS_ADMIN_PASSWORD: z.string().min(12, "CMS_ADMIN_PASSWORD must be at least 12 characters").optional(),
  CMS_SESSION_SECRET: z.string().min(32, "CMS_SESSION_SECRET must be at least 32 characters").optional(),
  // Celebrity lookup for the age and net worth tools and site search. Server-side only.
  API_NINJAS_KEY: z.string().min(10).optional(),
});

const parsed = schema.safeParse(process.env);
if (!parsed.success) {
  const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
  throw new Error(`Invalid environment configuration: ${issues}`);
}

// SITE_URL feeds every canonical tag, schema URL and share link. A deployed site must name
// its real domain: never the localhost default, and never a *.vercel.app address.
const siteHost = new URL(parsed.data.SITE_URL).hostname;
const notPublic = /^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(siteHost) || /\.vercel\.app$/i.test(siteHost);
if (process.env.VERCEL && !process.env.SITE_URL) {
  throw new Error("SITE_URL is not set. Set it to the site's public domain, e.g. https://talktrendmagazine.com");
}
if (notPublic && (parsed.data.ALLOW_INDEXING || process.env.VERCEL_ENV === "production")) {
  throw new Error(`SITE_URL is ${parsed.data.SITE_URL}; the live site must use its public domain, e.g. https://talktrendmagazine.com`);
}

export const env = {
  ...parsed.data,
  SITE_URL: parsed.data.SITE_URL.replace(/\/+$/, ""),
};
