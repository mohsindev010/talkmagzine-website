import Link from "next/link";
import { getLatest } from "@/lib/content/queries";
import { getSiteSettings } from "@/lib/content/settings";
import { formatDate, isoDate } from "@/lib/format";
import { StoryImage } from "./ArticleCard";

const CATEGORIES = [
  { href: "/category/latest-trends/", label: "Latest Trends" },
  { href: "/category/business-tycoons/", label: "Business Tycoons" },
  { href: "/category/celebrity-bios/", label: "Celebrity Bios" },
  { href: "/category/market-trends/", label: "Market Trends" },
];

const ABOUT = [
  { href: "/about-us/", label: "About Us" },
  { href: "/contact-us/", label: "Contact Us" },
  { href: "/write-for-us/", label: "Write for Us" },
  { href: "/privacy-policy/", label: "Privacy Policy" },
  { href: "/terms-and-conditions/", label: "Terms and Conditions" },
];

export async function Footer() {
  const [site, recent] = await Promise.all([getSiteSettings(), getLatest({ limit: 2 })]);
  const year = new Date().getFullYear();

  return (
    <footer className="footer">
      <div className="shell footer-grid">
        <div className="footer-about">
          <Link className="wordmark" href="/" aria-label="TalkTrend Magazine home">
            TALK<span>TREND</span>
          </Link>
          <p>{site.tagline}</p>
          {(site.contactEmail || site.postalAddress) && (
            <address>
              {site.contactEmail && <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>}
              {site.postalAddress && <span>{site.postalAddress}</span>}
            </address>
          )}
        </div>

        <section className="footer-column">
          <h2>Categories</h2>
          <ul>
            {CATEGORIES.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="footer-column">
          <h2>About TalkTrend</h2>
          <ul>
            {ABOUT.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </section>

        <section className="footer-column footer-stories">
          <h2>Recent Stories</h2>
          {recent.map((s) => (
            <Link key={s.id} className="footer-story" href={`/${s.slug}/`}>
              <StoryImage story={s} />
              <span>
                {s.title}
                <time dateTime={isoDate(s.publishedAt)}>{formatDate(s.publishedAt, site.editorialTimezone)}</time>
              </span>
            </Link>
          ))}
        </section>
      </div>
      <div className="shell footer-bottom">
        <span>
          © {year} {site.name}
        </span>
        {site.social.length > 0 && (
          <div>
            {site.social.map((s) => (
              <a key={s.url} href={s.url} rel="noopener">
                {s.label}
              </a>
            ))}
          </div>
        )}
      </div>
    </footer>
  );
}
