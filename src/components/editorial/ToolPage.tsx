import type { Metadata } from "next";
import Link from "next/link";
import { getPageByPath, getPageMeta } from "@/lib/content/article";
import { getSiteSettings } from "@/lib/content/settings";
import { faqJsonLd } from "@/lib/cms/faq";
import { jsonLdScript } from "@/lib/cms/jsonld";
import { env } from "@/lib/env";
import { CelebrityAgeTool } from "@/components/tools/CelebrityAgeTool";
import { CelebrityNetWorthTool } from "@/components/tools/CelebrityNetWorthTool";
import { PageHeader } from "./PageHeader";
import { Toolkit, type ToolId } from "./Toolkit";

/**
 * Each celebrity tool page has its own hero, calculator, trust notes and content,
 * as on the original WordPress site. The fixed wording below started as the original
 * pages' copy; claims the tools don't support (verified sources, comparisons) were
 * corrected after the 2026-12-09 audit. The long content and the FAQs live in the CMS page at
 * the same address (Pages → Celebrity Age/Net Worth Calculator), so editors can change them.
 */
type CelebTool = {
  kind: "age" | "worth";
  kicker: string;
  title: string;
  subtitle: string;
  intro: string;
  toolTitle: string;
  toolIntro: string;
  trust: { title: string; text: string }[];
  faqEyebrow: string;
  faqTitle: string;
};

const CELEB_TOOLS = {
  "/celebrity-age-calculator/": {
    kind: "age",
    kicker: "Exclusive Celebrity Tools",
    title: "Celebrity Age Calculator",
    subtitle: "Find Any Star's Exact Age Today",
    intro:
      "Calculate any celebrity's precise current age — in years, months, and days — from their date of birth. Search by name in the API Ninjas celebrity database, or enter any birth date manually for an instant result.",
    toolTitle: "Celebrity Age Calculator",
    toolIntro: "Enter any celebrity’s date of birth — or pick from our database — to see their exact age, life milestone timeline, and generation.",
    trust: [
      { title: "Named Source", text: "Birth dates come from the API Ninjas celebrity database" },
      { title: "Real-Time Calculation", text: "Age updates every day using today’s calendar date" },
      { title: "Leap-Year Corrected", text: "Gregorian calendar · ISO 8601 birth date standard" },
    ],
    faqEyebrow: "Frequently Asked Questions",
    faqTitle: "Celebrity Age Calculator — Questions & Answers",
  },
  "/celebrity-net-worth-calculator/": {
    kind: "worth",
    kicker: "Exclusive Celebrity Tools",
    title: "Celebrity Net Worth Calculator",
    subtitle: "Find Any Star's Estimated Wealth",
    intro:
      "Look up any celebrity's estimated net worth by name. Figures come from the API Ninjas celebrity database and are estimates, not confirmed wealth.",
    toolTitle: "Celebrity Net Worth Lookup",
    toolIntro: "Search any celebrity to see their estimated net worth, nationality, and occupation — looked up live in the API Ninjas celebrity database.",
    trust: [
      { title: "Named Source", text: "Estimates come from the API Ninjas celebrity database" },
      { title: "Estimates, Not Statements", text: "Figures represent informed approximations, not confirmed bank balances" },
      { title: "Looked Up Live", text: "Fetched when you search and kept for up to a day; we don't edit the figures" },
    ],
    faqEyebrow: "Frequently Asked Questions",
    faqTitle: "Celebrity Net Worth Calculator — Questions & Answers",
  },
} as const satisfies Record<string, CelebTool>;

const TOOLS_INDEX = {
  title: "Tools",
  description: "Free calculators from TalkTrend: the Celebrity Age Calculator, the Celebrity Net Worth Calculator, an age calculator, a net worth calculator and a five-letter word finder.",
};

export const TOOL_PAGES = { "/tools/": TOOLS_INDEX, ...CELEB_TOOLS };
type ToolPath = keyof typeof TOOL_PAGES;

export async function toolMetadata(path: ToolPath): Promise<Metadata> {
  const cms = await getPageMeta(path);
  const page: { title: string; intro?: string; description?: string } = TOOL_PAGES[path];
  return {
    title: cms?.seoTitle?.trim() || cms?.title || page.title,
    description: cms?.seoDescription?.trim() || page.intro || page.description,
    alternates: { canonical: `${env.SITE_URL}${path}` },
    ...(cms?.noindex ? { robots: { index: false, follow: true } } : {}),
  };
}

/** A celebrity tool in its card, on the tool's own page. */
function ToolCard({ tool: t }: { tool: CelebTool }) {
  const id = `ct-card-${t.kind}`;
  return (
    <section className="ct-card" aria-labelledby={id}>
      <div className="ct-card-head">
        <div>
          <h2 id={id}>{t.toolTitle}</h2>
          <p className="ct-card-intro">{t.toolIntro}</p>
        </div>
      </div>
      {t.kind === "age" ? <CelebrityAgeTool /> : <CelebrityNetWorthTool />}
    </section>
  );
}

/**
 * In the CMS a section label ("Definition", "Methodology", "Source 1") is a paragraph
 * holding only bold text, placed right before a heading. Mark those so they show as labels.
 */
function markSectionLabels(html: string): string {
  return html.replace(/<p>\s*<strong>([^<]{1,40})<\/strong>\s*<\/p>(\s*<h[23][\s>])/g, '<p class="ct-label-p">$1</p>$2');
}

/** `open`: which toolkit tool starts open on /tools/ (e.g. /tools/?tool=words). */
export async function ToolPage({ path, open }: { path: ToolPath; open?: ToolId }) {
  const site = await getSiteSettings();
  if (path === "/tools/") {
    const cms = await getPageMeta(path);
    return (
      <>
        <div className="shell">
          <PageHeader crumbs={[{ href: "/tools/", label: "Tools" }]} title={cms?.title ?? TOOLS_INDEX.title} deck={TOOLS_INDEX.description} />
        </div>
        <ul className="shell ct-index" aria-label="Celebrity tools">
          {(Object.entries(CELEB_TOOLS) as [keyof typeof CELEB_TOOLS, CelebTool][]).map(([href, t]) => (
            <li key={href} className="ct-link-card">
              <span className="ct-link-icon" aria-hidden="true">
                {t.kind === "age" ? "🎂" : "💰"}
              </span>
              <h2>{t.title}</h2>
              <p className="ct-link-sub">{t.subtitle}</p>
              <p>{t.toolIntro}</p>
              <Link className="button button-dark" href={href}>
                Open {t.title} <span aria-hidden="true">→</span>
              </Link>
            </li>
          ))}
        </ul>
        <Toolkit timeZone={site.editorialTimezone} initialOpen={open ?? "age"} />
      </>
    );
  }

  const t: CelebTool = CELEB_TOOLS[path];
  const page = await getPageByPath(path);
  const faqs = page?.faqs ?? [];
  // "On this page": the content's main sections (h2), then the FAQ.
  const sections = [...(page?.outline ?? []).filter((h) => h.level === 2), ...(faqs.length ? [{ id: "section-faqs", text: "Frequently Asked Questions" }] : [])];
  const otherPath = (Object.keys(CELEB_TOOLS) as (keyof typeof CELEB_TOOLS)[]).find((p) => p !== path)!;
  const other: CelebTool = CELEB_TOOLS[otherPath];
  const ld: object[] = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${env.SITE_URL}/` },
        { "@type": "ListItem", position: 2, name: "Tools", item: `${env.SITE_URL}/tools/` },
        { "@type": "ListItem", position: 3, name: t.title, item: `${env.SITE_URL}${path}` },
      ],
    },
  ];
  const customHasFaq = (page?.customSchema ?? []).some((x) => x["@type"] === "FAQPage");
  const faqLd = customHasFaq ? null : faqJsonLd(faqs);
  if (faqLd) ld.push(faqLd);
  for (const item of page?.customSchema ?? []) ld.push({ "@context": "https://schema.org", ...item });

  return (
    <>
      <div className="shell">
        <PageHeader
          crumbs={[
            { href: "/tools/", label: "Tools" },
            { href: path, label: t.title },
          ]}
          kicker={t.kicker}
          title={t.title}
          titleSub={t.subtitle}
          deck={t.intro}
          aside={
            /* The trust notes fill the hero's right-hand column (the page has no cover image). */
            <ul className="ct-trust" aria-label="About this tool">
              {t.trust.map((x) => (
                <li key={x.title}>
                  <strong>{x.title}</strong>
                  <span>{x.text}</span>
                </li>
              ))}
            </ul>
          }
        />

        <ToolCard tool={t} />

        {/* Long content with a sticky "On this page" list and the other calculator beside it. */}
        <div className="ct-body">
          <div className="ct-main">
            {page?.bodyHtml && <div className="post-body ct-content" dangerouslySetInnerHTML={{ __html: markSectionLabels(page.bodyHtml) }} />}

            {faqs.length > 0 && (
              <section className="ct-faq" aria-labelledby="section-faqs">
                <p className="ct-eyebrow">{t.faqEyebrow}</p>
                <h2 id="section-faqs">{t.faqTitle}</h2>
                {faqs.map((f, i) => (
                  <details key={i} open={i === 0}>
                    <summary>{f.q}</summary>
                    {f.a.split(/\n{2,}/).map((para, j) => (
                      <p key={j}>{para}</p>
                    ))}
                  </details>
                ))}
              </section>
            )}
          </div>
          <aside className="ct-aside" aria-label="More on this page">
            {sections.length > 0 && (
              <div className="post-outline-card ct-outline">
                <h2>On this page</h2>
                <nav aria-label="On this page">
                  <ol className="post-outline-list">
                    {sections.map((h) => (
                      <li key={h.id}>
                        <a href={`#${h.id}`}>{h.text}</a>
                      </li>
                    ))}
                  </ol>
                </nav>
              </div>
            )}
            <div className="ct-other">
              <span className="ct-link-icon" aria-hidden="true">
                {other.kind === "age" ? "🎂" : "💰"}
              </span>
              <p className="ct-eyebrow">Try our other tool</p>
              <p className="ct-other-title">{other.title}</p>
              <p className="ct-other-text">{other.subtitle}</p>
              <Link className="button button-dark" href={otherPath}>
                Open calculator <span aria-hidden="true">→</span>
              </Link>
            </div>
          </aside>
        </div>
      </div>
      {ld.map((item, i) => (
        <script key={i} type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(item) }} />
      ))}
    </>
  );
}
