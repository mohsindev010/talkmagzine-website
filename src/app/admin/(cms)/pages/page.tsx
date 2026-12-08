import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { listPages } from "@/lib/cms/lists";
import { TOOL_PATHS } from "@/lib/content/routes";
import { ConfirmSubmit, StateBadge } from "@/components/cms/ui";
import { deleteFromList } from "../list-actions";

export const metadata: Metadata = { title: "Pages" };

export default async function PagesPage({ searchParams }: PageProps<"/admin/pages">) {
  await requireAdmin();
  const [rows, sp] = await Promise.all([listPages(), searchParams]);
  return (
    <>
      <div className="cms-head">
        <h1>Pages</h1>
        <Link className="cms-btn cms-btn-primary" href="/admin/pages/new/">
          New page
        </Link>
        <p>About, contact, policy and tool pages. Tool pages keep their address; their text and SEO fields are edited here.</p>
        {sp.deleted && (
          <p className="cms-notice" data-tone="ok" style={{ marginTop: 0 }}>
            The page was deleted and is no longer on the public site.
          </p>
        )}
      </div>
      <table className="cms-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Status</th>
            <th className="cms-row-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const tool = (TOOL_PATHS as readonly string[]).includes(r.path);
            return (
              <tr key={r.id}>
                <td className="cms-title-cell">
                  <Link href={`/admin/pages/${r.id}/`}>{r.title}</Link>
                  <span className="cms-sub">
                    {r.path}
                    {tool && " · tool page"}
                    {r.needsOwnerReview && " · imported, needs owner review"}
                  </span>
                </td>
                <td>
                  <StateBadge state={r.state} />
                </td>
                <td className="cms-row-actions">
                  <a className="cms-btn cms-btn-sm" href={`/admin/preview/page/${r.id}/`} target="_blank" rel="noopener">
                    Preview
                  </a>
                  <Link className="cms-btn cms-btn-sm" href={`/admin/pages/${r.id}/`}>
                    Edit
                  </Link>
                  {!tool && (
                    <ConfirmSubmit
                      label="Delete"
                      title="Delete this page?"
                      body={`“${r.title}” will be removed from the public site and the CMS. Its address ${r.path} becomes free.`}
                      action={deleteFromList.bind(null, "page", r.id)}
                    />
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </>
  );
}
