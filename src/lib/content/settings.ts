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

const navLink = z.object({ label: z.string().min(1), href: z.string().min(1) });
export type NavLink = z.infer<typeof navLink>;

/**
 * Header and footer menus. The defaults are the menus the approved design shipped with,
 * so the site looks the same until an editor publishes changes.
 */
export const navigationSchema = z.object({
  /** Utility bar, left: the tool links ("Celebrity Age & Celebrity Net Worth"). */
  utilityLeft: z.array(navLink).default([
    { label: "Celebrity Age", href: "/celebrity-age-calculator/" },
    { label: "Celebrity Net Worth", href: "/celebrity-net-worth-calculator/" },
  ]),
  /** Utility bar, right. */
  utilityRight: z.array(navLink).default([
    { label: "Write for Us", href: "/write-for-us/" },
    { label: "About Us", href: "/about-us/" },
    { label: "Contact", href: "/contact-us/" },
  ]),
  /** Main menu. An item with sub-links becomes a dropdown (its own address is then not used). */
  primary: z
    .array(z.object({ label: z.string().min(1), href: z.string().default(""), children: z.array(navLink).default([]) }))
    .default([
      { label: "Latest", href: "/#browse", children: [] },
      { label: "Celebs", href: "/category/celebrity-bios/", children: [] },
      { label: "Tech", href: "/category/tech-trends/", children: [] },
      { label: "Fashion", href: "/category/fashion-style/", children: [] },
      {
        label: "Business",
        href: "",
        children: [
          { label: "Business Advice", href: "/category/business-advice/" },
          { label: "Business Tycoons", href: "/category/business-tycoons/" },
          { label: "Startups & Stories", href: "/category/startups-stories/" },
          { label: "Market Trends", href: "/category/market-trends/" },
        ],
      },
      {
        label: "More",
        href: "",
        children: [
          { label: "Behind the Scenes", href: "/category/behind-the-scenes/" },
          { label: "Politics & Culture", href: "/category/politics-culture/" },
          { label: "World News", href: "/category/world-news/" },
          { label: "How-To", href: "/category/how-to/" },
          { label: "Write for Us", href: "/write-for-us/" },
        ],
      },
      { label: "Tools", href: "/tools/", children: [] },
    ]),
  /** Footer link columns. "Recent Stories" is filled automatically and is not listed here. */
  footerColumns: z
    .array(z.object({ title: z.string().min(1), links: z.array(navLink).default([]) }))
    .default([
      {
        title: "Categories",
        links: [
          { label: "Latest Trends", href: "/category/latest-trends/" },
          { label: "Business Tycoons", href: "/category/business-tycoons/" },
          { label: "Celebrity Bios", href: "/category/celebrity-bios/" },
          { label: "Market Trends", href: "/category/market-trends/" },
        ],
      },
      {
        title: "About TalkTrend",
        links: [
          { label: "About Us", href: "/about-us/" },
          { label: "Contact Us", href: "/contact-us/" },
          { label: "Write for Us", href: "/write-for-us/" },
          { label: "Privacy Policy", href: "/privacy-policy/" },
          { label: "Terms and Conditions", href: "/terms-and-conditions/" },
        ],
      },
    ]),
});

export const siteSchema = z.object({
  name: z.string().default("TalkTrend Magazine"),
  tagline: z.string().default("Celebrity bios, trending topics, business insights, and culture stories."),
  /** Display timezone for dates. Stored instants are UTC. */
  editorialTimezone: z.string().default("Asia/Karachi"),
  /**
   * Contact details and social links default to what the approved design and the
   * live site publish. Owner to confirm (PROGRESS.md F08); set to null/[] to hide.
   */
  contactEmail: z.string().email().nullable().default("info.talktrendmagazine@gmail.com"),
  postalAddress: z.string().nullable().default("114 Monroe St, Douglas, MA 01516, USA"),
  social: z
    .array(z.object({ label: z.string(), url: z.string().url() }))
    .default([
      { label: "Facebook", url: "https://www.facebook.com/people/Talk-Trend-Magazine/61580337958909/" },
      { label: "Pinterest", url: "https://www.pinterest.com/talktrendmagazine0304/" },
    ]),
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

/** Validates and stores a settings value. Returns the parse error message on bad input. */
export async function writeSettings<T extends z.ZodType>(key: string, schema: T, value: unknown): Promise<{ ok: true } | { ok: false; error: string }> {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, error: `${i.path.join(" › ") || "value"}: ${i.message}` };
  }
  await db
    .insert(s.settings)
    .values({ key, value: parsed.data as object })
    .onConflictDoUpdate({ target: s.settings.key, set: { value: parsed.data as object, updatedAt: new Date() } });
  return { ok: true };
}

/** Header & footer edits waiting to be published (navigation plus the contact details shown in the footer). */
export const chromeDraftSchema = z.object({
  navigation: navigationSchema,
  site: siteSchema.pick({ tagline: true, contactEmail: true, postalAddress: true, social: true }),
});
export type ChromeDraft = z.infer<typeof chromeDraftSchema>;

export async function getChromeDraft(): Promise<ChromeDraft | null> {
  const [row] = await db.select({ value: s.settings.value }).from(s.settings).where(eq(s.settings.key, "navigation:draft"));
  if (!row) return null;
  const parsed = chromeDraftSchema.safeParse(row.value);
  return parsed.success ? parsed.data : null;
}

export async function deleteSettings(key: string) {
  await db.delete(s.settings).where(eq(s.settings.key, key));
}
