import Link from "next/link";
import { Fragment, type ReactNode } from "react";

/**
 * Breadcrumb and headline for category, search, tool and other listing pages.
 * Built from the article page's own pieces (post-crumbs, post-hero, post-kicker,
 * post-deck) so every page header matches the approved design.
 */
export function PageHeader({
  crumbs = [],
  kicker,
  count,
  title,
  titleSub,
  deck,
  children,
  aside,
}: {
  crumbs?: { href: string; label: string }[];
  kicker?: string;
  count?: string;
  title: string;
  /** Second line of the headline, e.g. "Find Any Star's Exact Age Today". */
  titleSub?: string;
  deck?: string | null;
  children?: ReactNode;
  /** Shown beside the headline on wide screens (the hero's second column), e.g. a tool's trust notes. */
  aside?: ReactNode;
}) {
  return (
    <>
      <nav className="post-crumbs" aria-label="Breadcrumb">
        <Link href="/">Home</Link>
        {crumbs.map((c) => (
          <Fragment key={c.href}>
            <span aria-hidden="true">/</span>
            <Link href={c.href}>{c.label}</Link>
          </Fragment>
        ))}
      </nav>
      <header className="post-hero">
        <div className="post-hero-copy">
          {(kicker || count) && (
            <div className="post-kicker">
              {kicker && <span className="post-category">{kicker}</span>}
              {count && <span>{count}</span>}
            </div>
          )}
          <h1 id="page-title" data-long-title={title.length > 66 ? "" : undefined}>
            {title}
            {titleSub && <span className="post-title-sub">{titleSub}</span>}
          </h1>
          {deck && <p className="post-deck">{deck}</p>}
          {children}
        </div>
        {aside}
      </header>
    </>
  );
}
