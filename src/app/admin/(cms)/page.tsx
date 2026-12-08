import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { overview } from "@/lib/cms/lists";
import { getSiteSettings } from "@/lib/content/settings";
import { StateBadge } from "@/components/cms/ui";

export const metadata: Metadata = { title: "Overview" };

export default async function Overview() {
  await requireAdmin();
  const [{ counts, drafts }, site] = await Promise.all([overview(), getSiteSettings()]);
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: site.editorialTimezone, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  return (
    <>
      <div className="cms-head">
        <h1>Overview</h1>
        <Link className="cms-btn cms-btn-primary" href="/admin/articles/new/">
          New article
        </Link>
        <Link className="cms-btn" href="/admin/media/">
          Upload images
        </Link>
      </div>
      <div className="cms-stats">
        <Link className="cms-stat" href="/admin/articles/?state=published">
          <strong>{counts.published}</strong>
          <span>Published articles</span>
        </Link>
        <Link className="cms-stat" href="/admin/articles/?state=draft">
          <strong>{counts.drafts}</strong>
          <span>Drafts</span>
        </Link>
        <Link className="cms-stat" href="/admin/articles/?state=changes">
          <strong>{counts.changes}</strong>
          <span>Unpublished changes</span>
        </Link>
        <Link className="cms-stat" href="/admin/articles/?state=scheduled">
          <strong>{counts.scheduled}</strong>
          <span>Scheduled</span>
        </Link>
        <Link className="cms-stat" href="/admin/pages/">
          <strong>{counts.pages}</strong>
          <span>Pages</span>
        </Link>
        <Link className="cms-stat" href="/admin/media/">
          <strong>{counts.media}</strong>
          <span>Images</span>
        </Link>
      </div>
      <div className="cms-grid">
        <section className="cms-panel">
          <h2>Your drafts</h2>
          {drafts.length === 0 ? (
            <p className="cms-hint">No drafts or unpublished changes. Everything is live.</p>
          ) : (
            <table className="cms-table">
              <tbody>
                {drafts.map((d) => (
                  <tr key={d.id}>
                    <td className="cms-title-cell">
                      <Link href={`/admin/articles/${d.id}/`}>{d.title}</Link>
                      <span className="cms-sub">Saved {fmt.format(d.at)}</span>
                    </td>
                    <td className="cms-row-actions">
                      <StateBadge state={d.state} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}
