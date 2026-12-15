import Link from "next/link";
import { getLatest } from "@/lib/content/queries";
import { getNavigationSettings } from "@/lib/content/settings";
import { SearchDialog } from "@/components/reader/SearchDialog";
import { ReadingList } from "@/components/reader/ReadingList";
import { MenuButton } from "@/components/reader/MenuButton";
import { NavDropdown } from "@/components/reader/NavDropdown";

export async function Header() {
  const [latest, nav] = await Promise.all([getLatest({ limit: 5 }), getNavigationSettings()]);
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
            {nav.utilityRight.map((l, i) => (
              <Link key={l.href + i} href={l.href}>
                {l.label}
              </Link>
            ))}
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
          {nav.primary.map((item, i) =>
            item.children.length ? (
              <NavDropdown key={item.label + i} label={item.label} links={item.children} />
            ) : (
              <Link key={item.href + i} href={item.href || "/"} className={item.href === "/tools/" ? "nav-tools" : undefined}>
                {item.label}
              </Link>
            ),
          )}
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
