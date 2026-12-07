import Link from "next/link";
import { getActiveCategories, getLatest } from "@/lib/content/queries";
import { getSiteSettings } from "@/lib/content/settings";

const ABOUT_LINKS = [
  { href: "/about-us/", label: "About us" },
  { href: "/contact-us/", label: "Contact us" },
  { href: "/write-for-us/", label: "Write for us" },
  { href: "/privacy-policy/", label: "Privacy policy" },
  { href: "/terms-and-conditions/", label: "Terms and conditions" },
];

const TOOL_LINKS = [
  { href: "/celebrity-age-calculator/", label: "Celebrity age calculator" },
  { href: "/celebrity-net-worth-calculator/", label: "Celebrity net worth" },
  { href: "/tools/word-finder/", label: "5-letter word finder" },
];

export async function Footer() {
  const [site, categories, recent] = await Promise.all([getSiteSettings(), getActiveCategories(), getLatest({ limit: 4 })]);
  const year = new Date().getFullYear();

  return (
    <footer className="site-footer">
      <div className="wrap site-footer__grid">
        <div className="site-footer__brand">
          <Link href="/" className="wordmark wordmark--light" aria-label="TalkTrend Magazine, home">
            Talk<span>Trend</span>
          </Link>
          <p>{site.tagline}</p>
          {site.contactEmail && (
            <p>
              <a href={`mailto:${site.contactEmail}`}>{site.contactEmail}</a>
            </p>
          )}
        </div>

        <nav aria-labelledby="footer-sections">
          <h2 id="footer-sections" className="site-footer__heading">Sections</h2>
          <ul>
            {categories.slice(0, 8).map((c) => (
              <li key={c.slug}>
                <Link href={`/category/${c.slug}/`}>{c.name}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-labelledby="footer-tools">
          <h2 id="footer-tools" className="site-footer__heading">Tools</h2>
          <ul>
            {TOOL_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
          <h2 className="site-footer__heading site-footer__heading--spaced">Magazine</h2>
          <ul>
            {ABOUT_LINKS.map((l) => (
              <li key={l.href}>
                <Link href={l.href}>{l.label}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <section aria-labelledby="footer-recent">
          <h2 id="footer-recent" className="site-footer__heading">Recent stories</h2>
          <ul className="site-footer__recent">
            {recent.map((r) => (
              <li key={r.id}>
                <Link href={`/${r.slug}/`}>{r.title}</Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <div className="wrap site-footer__legal">
        <p>
          © {year} {site.name}
        </p>
      </div>
    </footer>
  );
}
