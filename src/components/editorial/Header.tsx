import Link from "next/link";
import { getActiveCategories } from "@/lib/content/queries";
import { getNavigationSettings } from "@/lib/content/settings";

/** Header categories come from the Navigation global; links to empty categories are dropped. */
async function getNavItems() {
  const [nav, active] = await Promise.all([getNavigationSettings(), getActiveCategories()]);
  const bySlug = new Map(active.map((c) => [c.slug, c]));
  return nav.headerCategories.map((slug) => bySlug.get(slug)).filter((c) => !!c);
}

export async function Header() {
  const items = await getNavItems();
  return (
    <header className="site-header">
      <div className="site-header__bar wrap">
        <Link href="/" className="wordmark" aria-label="TalkTrend Magazine, home">
          Talk<span>Trend</span>
        </Link>

        <nav className="site-nav" aria-label="Sections">
          <ul>
            {items.map((c) => (
              <li key={c.slug}>
                <Link href={`/category/${c.slug}/`}>{c.name}</Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="site-header__actions">
          <Link href="/tools/" className="header-link">
            Tools
          </Link>
          <Link href="/search/" className="icon-button" aria-label="Search">
            <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
              <circle cx="10.5" cy="10.5" r="6.5" fill="none" stroke="currentColor" strokeWidth="2" />
              <path d="M15.5 15.5 21 21" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
            </svg>
          </Link>

          {/* Mobile menu: works without JavaScript */}
          <details className="mobile-menu">
            <summary className="icon-button" aria-label="Menu">
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false">
                <path d="M3 6h18M3 12h18M3 18h18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
              </svg>
            </summary>
            <nav className="mobile-menu__panel" aria-label="Menu">
              <ul>
                {items.map((c) => (
                  <li key={c.slug}>
                    <Link href={`/category/${c.slug}/`}>{c.name}</Link>
                  </li>
                ))}
                <li>
                  <Link href="/tools/">Tools</Link>
                </li>
                <li>
                  <Link href="/search/">Search</Link>
                </li>
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
