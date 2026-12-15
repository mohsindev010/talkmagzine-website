import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { overview } from "@/lib/cms/lists";
import { getSiteSettings } from "@/lib/content/settings";
import { StateBadge } from "@/components/cms/ui";
import { CmsIcon, type IconName } from "@/components/cms/icons";

export const metadata: Metadata = { title: "Overview" };

function greeting(hour: number) {
  if (hour < 12) return "Good morning";
  if (hour < 18) return "Good afternoon";
  return "Good evening";
}

export default async function Overview() {
  await requireAdmin();
  const [{ counts, drafts }, site] = await Promise.all([overview(), getSiteSettings()]);
  const tz = site.editorialTimezone;
  const fmt = new Intl.DateTimeFormat("en-GB", { timeZone: tz, day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const now = new Date();
  const hour = Number(new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(now));
  const today = new Intl.DateTimeFormat("en-GB", { timeZone: tz, weekday: "long", day: "numeric", month: "long", year: "numeric" }).format(now);

  const stats: { href: string; n: number; label: string; icon: IconName; tone: string }[] = [
    { href: "/admin/articles/?state=published", n: counts.published, label: "Published articles", icon: "check", tone: "ok" },
    { href: "/admin/articles/?state=draft", n: counts.drafts, label: "Drafts", icon: "pen", tone: "muted" },
    { href: "/admin/articles/?state=changes", n: counts.changes, label: "Unpublished changes", icon: "alert", tone: "warn" },
    { href: "/admin/articles/?state=scheduled", n: counts.scheduled, label: "Scheduled", icon: "clock", tone: "info" },
    { href: "/admin/pages/", n: counts.pages, label: "Pages", icon: "page", tone: "muted" },
    { href: "/admin/media/", n: counts.media, label: "Images", icon: "image", tone: "muted" },
  ];

  const shortcuts: { href: string; label: string; hint: string; icon: IconName }[] = [
    { href: "/admin/articles/new/", label: "Write an article", hint: "Start a new draft", icon: "pen" },
    { href: "/admin/media/", label: "Upload images", hint: "Add to the media library", icon: "upload" },
    { href: "/admin/homepage/", label: "Curate homepage", hint: "Pick the lead stories", icon: "layout" },
    { href: "/admin/navigation/", label: "Header & footer", hint: "Edit site navigation", icon: "menu" },
  ];

  return (
    <>
      <header className="cms-hero">
        <div>
          <p className="cms-hero-date">{today}</p>
          <h1>{greeting(hour)}.</h1>
          <p className="cms-hero-sub">
            {counts.drafts + counts.changes > 0
              ? `${counts.drafts + counts.changes} item${counts.drafts + counts.changes === 1 ? "" : "s"} waiting to be published.`
              : "Everything is live. Time to write something new."}
          </p>
        </div>
        <div className="cms-actions">
          <Link className="cms-btn cms-btn-primary" href="/admin/articles/new/">
            <CmsIcon name="plus" size={16} />
            New article
          </Link>
          <Link className="cms-btn cms-btn-ghost" href="/" target="_blank" rel="noopener">
            <CmsIcon name="external" size={16} />
            View site
          </Link>
        </div>
      </header>

      <div className="cms-stats">
        {stats.map((st) => (
          <Link key={st.href} className="cms-stat" data-tone={st.tone} href={st.href}>
            <span className="cms-stat-icon">
              <CmsIcon name={st.icon} size={20} />
            </span>
            <strong>{st.n.toLocaleString("en-GB")}</strong>
            <span>{st.label}</span>
          </Link>
        ))}
      </div>

      <div className="cms-dash">
        <section className="cms-panel">
          <div className="cms-panel-head">
            <h2>Your drafts</h2>
            <Link className="cms-btn-link" href="/admin/articles/?state=draft">
              See all
            </Link>
          </div>
          {drafts.length === 0 ? (
            <div className="cms-empty">
              <CmsIcon name="check" size={32} />
              <p>No drafts or unpublished changes. Everything is live.</p>
            </div>
          ) : (
            <table className="cms-table cms-table-flat">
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

        <section className="cms-panel">
          <div className="cms-panel-head">
            <h2>Quick actions</h2>
          </div>
          <div className="cms-shortcuts">
            {shortcuts.map((sc) => (
              <Link key={sc.href} className="cms-shortcut" href={sc.href}>
                <span className="cms-shortcut-icon">
                  <CmsIcon name={sc.icon} size={18} />
                </span>
                <span>
                  <strong>{sc.label}</strong>
                  <small>{sc.hint}</small>
                </span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </>
  );
}
