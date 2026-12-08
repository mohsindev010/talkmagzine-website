import Link from "next/link";
import { pageWindow } from "@/lib/pagination";

/**
 * Previous/next and numbered pages, using the design's outline buttons and topic-filter pills.
 * `href(n)` builds the address of page n.
 */
export function Pagination({ current, total, href }: { current: number; total: number; href: (n: number) => string }) {
  if (total <= 1) return null;
  return (
    <nav className="shell section pagination" aria-label="Pages">
      {current > 1 ? (
        <Link className="button button-outline" href={href(current - 1)} rel="prev">
          Previous
        </Link>
      ) : null}
      <div className="filters">
        {pageWindow(current, total).map((n, i) =>
          n === "gap" ? (
            <span key={`gap-${i}`} className="pagination-gap" aria-hidden="true">
              …
            </span>
          ) : (
            <Link key={n} className="filter" href={href(n)} aria-current={n === current ? "page" : undefined} aria-label={`Page ${n}`}>
              {n}
            </Link>
          ),
        )}
      </div>
      {current < total ? (
        <Link className="button button-outline" href={href(current + 1)} rel="next">
          Next
        </Link>
      ) : null}
    </nav>
  );
}
