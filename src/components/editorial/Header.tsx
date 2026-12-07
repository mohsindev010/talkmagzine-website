import Link from "next/link";
import { getLatest } from "@/lib/content/queries";
import { SearchDialog } from "@/components/reader/SearchDialog";
import { ReadingList } from "@/components/reader/ReadingList";
import { MenuButton } from "@/components/reader/MenuButton";

const BUSINESS = [
  { href: "/category/business-advice/", label: "Business Advice" },
  { href: "/category/business-tycoons/", label: "Business Tycoons" },
  { href: "/category/startups-stories/", label: "Startups & Stories" },
  { href: "/category/market-trends/", label: "Market Trends" },
];

const MORE = [
  { href: "/category/behind-the-scenes/", label: "Behind the Scenes" },
  { href: "/category/politics-culture/", label: "Politics & Culture" },
  { href: "/category/world-news/", label: "World News" },
  { href: "/category/how-to/", label: "How-To" },
  { href: "/write-for-us/", label: "Write for Us" },
];

export async function Header() {
  const latest = await getLatest({ limit: 5 });
  const quick = latest.map((s) => ({
    id: s.id,
    slug: s.slug,
    title: s.title,
    category: s.category?.name ?? null,
    image: s.image?.url ?? null,
  }));

  return (
    <header id="top" className="header">
      <div className="utility">
        <div className="shell utility-inner">
          <div>
            <Link href="/celebrity-age-calculator/">Celebrity Age</Link>
            <span>&amp;</span>
            <Link href="/celebrity-net-worth-calculator/">Celebrity Net Worth</Link>
          </div>
          <div>
            <Link href="/write-for-us/">Write for Us</Link>
            <Link href="/about-us/">About Us</Link>
            <Link href="/contact-us/">Contact</Link>
          </div>
          <Link href="/tools/" className="utility-tools-link">
            Tools
          </Link>
        </div>
      </div>

      <div className="shell masthead">
        <Link className="brand" href="/" aria-label="TalkTrend Magazine home">
          <span className="wordmark" aria-hidden="true">
            <span className="brand-talk">TALK</span>
            <span className="brand-trend">TREND</span>
          </span>
          <span className="brand-caption" aria-hidden="true">
            Magazine &amp; Culture
          </span>
        </Link>

        <nav className="primary-nav" id="primary-nav" aria-label="Main navigation">
          <Link href="/#browse">Latest</Link>
          <Link href="/category/celebrity-bios/">Celebs</Link>
          <Link href="/category/tech-trends/">Tech</Link>
          <Link href="/category/fashion-style/">Fashion</Link>
          <details className="nav-details">
            <summary>Business</summary>
            <div>
              {BUSINESS.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
          <details className="nav-details">
            <summary>More</summary>
            <div>
              {MORE.map((l) => (
                <Link key={l.href} href={l.href}>
                  {l.label}
                </Link>
              ))}
            </div>
          </details>
          <Link href="/tools/" className="nav-tools">
            Tools
          </Link>
        </nav>

        <div className="header-actions">
          <SearchDialog latest={quick} />
          <ReadingList />
          <MenuButton controls="primary-nav" />
        </div>
      </div>
    </header>
  );
}
