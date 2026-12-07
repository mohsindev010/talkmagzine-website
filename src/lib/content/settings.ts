import "server-only";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema as s } from "@/db";

/**
 * Globals editors control from the CMS. Each has a schema and safe defaults,
 * so the site renders sensibly before anything has been curated.
 */
export const homepageSchema = z.object({
  /** Editor-ordered cover stories. Empty → the newest stories are used. */
  featuredIds: z.array(z.number().int()).default([]),
  /** Editor's Picks rail. Empty → the section is hidden (never auto-filled). */
  editorsPickIds: z.array(z.number().int()).default([]),
  /** Spotlight story. Unset → the section is hidden. */
  spotlightId: z.number().int().nullable().default(null),
  spotlightLabel: z.string().default("Spotlight"),
  /** Category rails shown below Latest, in order, by slug. */
  categoryRails: z.array(z.string()).default(["celebrity-bios", "tech-trends", "startups-stories", "market-trends"]),
  latestCount: z.number().int().min(4).max(24).default(8),
});

export const navigationSchema = z.object({
  /** Header category links, by slug, in order. */
  headerCategories: z
    .array(z.string())
    .default(["celebrity-bios", "latest-trends", "tech-trends", "business-tycoons", "startups-stories", "market-trends"]),
});

export const siteSchema = z.object({
  name: z.string().default("TalkTrend Magazine"),
  tagline: z.string().default("Celebrity, business and technology stories worth your time."),
  /** Display timezone for dates. Stored instants are UTC. */
  editorialTimezone: z.string().default("Asia/Karachi"),
  /** Only verified details are shown; empty values are hidden rather than guessed. */
  contactEmail: z.string().email().nullable().default(null),
  social: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
});

export type HomepageSettings = z.infer<typeof homepageSchema>;
export type NavigationSettings = z.infer<typeof navigationSchema>;
export type SiteSettings = z.infer<typeof siteSchema>;

async function read<T extends z.ZodType>(key: string, schema: T): Promise<z.infer<T>> {
  const [row] = await db.select({ value: s.settings.value }).from(s.settings).where(eq(s.settings.key, key));
  const parsed = schema.safeParse(row?.value ?? {});
  // A malformed stored value must not take the site down: fall back to defaults.
  return parsed.success ? parsed.data : schema.parse({});
}

export const getHomepageSettings = () => read("homepage", homepageSchema);
export const getNavigationSettings = () => read("navigation", navigationSchema);
export const getSiteSettings = () => read("site", siteSchema);
