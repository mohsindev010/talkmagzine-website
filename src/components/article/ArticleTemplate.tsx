import Link from "next/link";
import { decode } from "html-entities";
import type { Faq } from "@/db/schema";
import { env } from "@/lib/env";
import type { ArticleView, PageView } from "@/lib/content/article";
import type { StoryCard } from "@/lib/content/queries";
import { faqJsonLd } from "@/lib/cms/faq";
import { jsonLdScript } from "@/lib/cms/jsonld";
import { formatDate, isoDate } from "@/lib/format";
import { ArticleCard } from "@/components/editorial/ArticleCard";
import { SaveButton } from "@/components/reader/SaveButton";
import { ArticleProgress } from "./ArticleProgress";
import { CopyLink, CopyPrompt } from "./CopyControls";

/**
 * The article and CMS page templates in the approved design. Shared by the public
 * route and the CMS preview, so a preview is exactly what will be published.
 */
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");

/** Search-engine data for the story. `<` is escaped so body text can never close the script tag. */
function JsonLd({ data }: { data: unknown }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdScript(data) }} />;
}

const FAQ_ID = "section-faqs";

/** Editor FAQs under the body, styled as body text, with FAQPage JSON-LD added by the caller. */
function Faqs({ faqs }: { faqs: Faq[] }) {
  if (!faqs.length) return null;
  return (
    <section className="post-body post-faq" aria-labelledby={FAQ_ID}>
      <h2 id={FAQ_ID}>Frequently Asked Questions</h2>
      {faqs.map((f, i) => (
        <div key={i}>
          <h3>{f.q}</h3>
          <p>{f.a}</p>
        </div>
      ))}
    </section>
  );
}

/** Editor schema is added after the page's own; an editor FAQPage replaces the generated one. */
function withExtras(base: object[], faqs: Faq[], custom: Record<string, unknown>[] | null): object[] {
  const out = [...base];
  const customHasFaq = (custom ?? []).some((x) => x["@type"] === "FAQPage");
  const faq = customHasFaq ? null : faqJsonLd(faqs);
  if (faq) out.push(faq);
  for (const item of custom ?? []) out.push({ "@context": "https://schema.org", ...item });
  return out;
}

export function ArticleTemplate({
  article: a,
  related,
  timeZone,
  siteName,
}: {
  article: ArticleView;
  related: StoryCard[];
  timeZone: string;
  siteName: string;
}) {
  const url = encodeURIComponent(a.canonical);
  const title = encodeURIComponent(a.title);
  const share = [
    { name: "Facebook", icon: "facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
    { name: "X", icon: "x", href: `https://twitter.com/intent/tweet?url=${url}&text=${title}` },
    {
      name: "Pinterest",
      icon: "pinterest",
      href: `https://www.pinterest.com/pin/create/button/?url=${url}${a.image ? `&media=${encodeURIComponent(a.image.absoluteUrl)}` : ""}&description=${title}`,
    },
  ];
  // The exact wording the editors chose for every "Ask AI" link and the copy-prompt button.
  const prompt = `Please summarize the article "${a.title} - ${siteName}", highlight its key takeaways, and explain the most important insights: ${a.canonical}`;
  const q = encodeURIComponent(prompt);
  const assistants = [
    { name: "ChatGPT", icon: "chatgpt", href: `https://chatgpt.com/?q=${q}` },
    { name: "Perplexity", icon: "perplexity", href: `https://www.perplexity.ai/search?q=${q}` },
    { name: "Google AI", icon: "google-ai", href: `https://www.google.com/search?udm=50&q=${q}` },
  ];
  const host = new URL(env.SITE_URL).hostname;
  const author = a.authors[0];
  const categoryHref = a.category ? `/category/${a.category.slug}/` : null;
  const saved = { id: a.id, slug: a.slug, title: a.title, category: a.category?.name ?? null, image: a.image?.url ?? null };

  const sections = a.faqs.length ? [...a.outline, { id: FAQ_ID, text: "Frequently Asked Questions" }] : a.outline;
  const outline = (
    <nav aria-label="In this article">
      <ol className="post-outline-list">
        {sections.map((h) => (
          <li key={h.id}>
            <a href={`#${h.id}`}>{h.text}</a>
          </li>
        ))}
      </ol>
    </nav>
  );

  const ld = withExtras([
    {
      "@context": "https://schema.org",
      "@type": a.schemaType,
      headline: a.title,
      description: a.metaDescription ?? undefined,
      image: a.image ? [a.image.absoluteUrl] : undefined,
      datePublished: a.publishedAt.toISOString(),
      dateModified: (a.updatedAt ?? a.publishedAt).toISOString(),
      author: a.authors.map((x) => ({ "@type": "Person", name: x.name })),
      publisher: { "@type": "Organization", name: siteName, url: env.SITE_URL },
      mainEntityOfPage: { "@type": "WebPage", "@id": a.canonical },
      articleSection: a.category?.name,
    },
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        { "@type": "ListItem", position: 1, name: "Home", item: `${env.SITE_URL}/` },
        ...(a.category ? [{ "@type": "ListItem", position: 2, name: a.category.name, item: `${env.SITE_URL}${categoryHref}` }] : []),
      ],
    },
  ], a.faqs, a.customSchema);

  return (
    <article className="post-page" aria-labelledby="post-title">
      <JsonLd data={ld} />
      <ArticleProgress sectionIds={sections.map((h) => h.id)} />
      <div className="shell">
        <nav className="post-crumbs" aria-label="Breadcrumb">
          <Link href="/">Home</Link>
          {a.category && (
            <>
              <span aria-hidden="true">/</span>
              <Link href={categoryHref!}>{a.category.name}</Link>
            </>
          )}
        </nav>

        <header className="post-hero">
          <div className="post-hero-copy">
            <div className="post-kicker">
              {a.category && (
                <Link href={categoryHref!} className="post-category">
                  {a.category.name}
                </Link>
              )}
              <span>{a.readingMinutes} min read</span>
            </div>
            <h1 id="post-title" data-long-title={a.title.length > 66 ? "" : undefined}>
              {a.title}
            </h1>
            <div className="post-byline">
              {author &&
                (author.portrait ? (
                  // eslint-disable-next-line @next/next/no-img-element -- switch to next/image once media is on durable storage
                  <img className="post-author-mark" src={author.portrait} alt="" width={38} height={38} decoding="async" />
                ) : (
                  <span className="post-author-mark" aria-hidden="true">
                    {initials(author.name)}
                  </span>
                ))}
              <div>
                {a.authors.length > 0 && <span>{a.authors.map((x) => x.name).join(" & ")}</span>}
                <time dateTime={isoDate(a.publishedAt)}>{formatDate(a.publishedAt, timeZone)}</time>
              </div>
            </div>
            <div className="post-actions">
              <SaveButton story={saved} />
              <CopyLink url={a.canonical} />
            </div>
          </div>
          {a.image && (
            <figure className="post-hero-picture">
              <div>
                {/* eslint-disable-next-line @next/next/no-img-element -- switch to next/image once media is on durable storage */}
                <img src={a.image.url} alt={a.image.alt} fetchPriority="high" decoding="async" />
              </div>
            </figure>
          )}
        </header>

        <div className="post-content-grid">
          <nav className="post-share" aria-label="Share this article">
            {share.map((s) => (
              <a key={s.icon} href={s.href} aria-label={`Share on ${s.name}`} target="_blank" rel="noopener noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                <img src={`/icons/${s.icon}.svg`} alt="" width={24} height={24} />
              </a>
            ))}
          </nav>

          <div className="post-reader-tools">
            <a className="post-preferred" href={`https://www.google.com/preferences/source?q=${encodeURIComponent(host)}`} target="_blank" rel="noopener noreferrer">
              {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
              <img src="/icons/google.svg" alt="" width={19} height={19} />
              <span>Add to Preferred Sources</span>
            </a>
            <section className="post-ask-ai" id="ask-ai" aria-labelledby="ask-ai-title">
              <h2 id="ask-ai-title">Ask AI about this article</h2>
              <p>Open an assistant with a prompt for the key points in this story.</p>
              <div className="post-ai-options">
                {assistants.map((x) => (
                  <a key={x.icon} href={x.href} target="_blank" rel="noopener noreferrer">
                    {/* eslint-disable-next-line @next/next/no-img-element -- static icon */}
                    <img src={`/icons/${x.icon}.svg`} alt="" width={17} height={17} />
                    {x.name}
                  </a>
                ))}
              </div>
              <CopyPrompt prompt={prompt} />
            </section>
          </div>

          <div className="post-main-column">
            {sections.length > 0 && (
              <details className="post-outline-mobile">
                <summary>In this article</summary>
                {outline}
              </details>
            )}
            {a.disclosure && <p className="post-deck">{a.disclosure}</p>}
            {/* Body HTML is sanitised against an allowlist when it is imported or saved (src/lib/content/html.ts). */}
            <div className="post-body" dangerouslySetInnerHTML={{ __html: a.bodyHtml }} />
            <Faqs faqs={a.faqs} />
            {a.sources.length > 0 && (
              <p className="post-source">
                Sources:{" "}
                {a.sources.map((src, i) => (
                  <span key={i}>
                    {i > 0 && "; "}
                    {src.url ? (
                      <a href={src.url} target="_blank" rel="noopener noreferrer">
                        {src.label}
                      </a>
                    ) : (
                      src.label
                    )}
                  </span>
                ))}
              </p>
            )}
            {a.authors.map((x) => (
              <section key={x.slug} className="post-author" aria-labelledby={`post-author-${x.slug}`}>
                {x.portrait ? (
                  // eslint-disable-next-line @next/next/no-img-element -- switch to next/image once media is on durable storage
                  <img src={x.portrait} alt="" width={96} height={96} loading="lazy" decoding="async" />
                ) : (
                  <span className="post-author-mark post-author-portrait" aria-hidden="true">
                    {initials(x.name)}
                  </span>
                )}
                <div>
                  {/* Author pages are not built yet, so the name is not a link. */}
                  <h2 id={`post-author-${x.slug}`}>{x.name}</h2>
                  {x.role && <p className="post-author-role">{x.role}</p>}
                  {x.bio && <p className="post-author-bio">{x.bio}</p>}
                </div>
              </section>
            ))}
          </div>

          <aside className="post-rail">
            {related.length > 0 && (
              <section className="post-related" aria-labelledby="related-title">
                <div className="section-heading">
                  <h2 id="related-title">Related Articles</h2>
                </div>
                <div className="post-related-grid">
                  {related.map((story) => (
                    <ArticleCard key={story.id} story={story} variant="related" timeZone={timeZone} />
                  ))}
                </div>
              </section>
            )}
            {sections.length > 0 && (
              <div className="post-outline-desktop">
                <div className="post-outline-card">
                  <h2>In this article</h2>
                  {outline}
                </div>
              </div>
            )}
          </aside>
        </div>
      </div>
    </article>
  );
}

const plain = (html: string) =>
  decode(html.replace(/<[^>]*>/g, ""))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * The imported pages open their body with a heading that repeats the page title
 * ("Privacy Policy" under the "Privacy Policy" headline). Drop that first heading
 * when it starts with the title, so the page has one headline.
 */
function withoutRepeatedTitle(html: string, title: string) {
  // Imported bodies often open inside empty wrapper <div>s left over from WordPress.
  const first = /^((?:\s*<(?:div|section)\b[^>]*>)*\s*)<h([1-3])\b[^>]*>([\s\S]*?)<\/h\2>/i.exec(html);
  if (!first) return html;
  const t = plain(title);
  return t && plain(first[3]!).startsWith(t) ? first[1] + html.slice(first[0].length) : html;
}

/**
 * CMS pages (About, Contact, policies). The design has no page template, so this uses
 * the article page's own pieces: headline and body column, without the breadcrumb,
 * picture, byline or reader tools.
 */
export function PageTemplate({ page }: { page: PageView }) {
  const ld = withExtras([], page.faqs, page.customSchema);
  return (
    <article className="post-page static-page" aria-labelledby="post-title">
      {ld.length > 0 && <JsonLd data={ld} />}
      <div className="shell">
        <header className="post-hero">
          <div className="post-hero-copy">
            <h1 id="post-title" data-long-title={page.title.length > 66 ? "" : undefined}>
              {page.title}
            </h1>
          </div>
        </header>
        <div className="post-content-grid">
          <div className="post-main-column">
            <div className="post-body" dangerouslySetInnerHTML={{ __html: withoutRepeatedTitle(page.bodyHtml, page.title) }} />
            <Faqs faqs={page.faqs} />
          </div>
        </div>
      </div>
    </article>
  );
}
