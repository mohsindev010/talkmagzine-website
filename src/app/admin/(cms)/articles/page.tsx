import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { editorOptions, listArticles } from "@/lib/cms/lists";
import { getSiteSettings } from "@/lib/content/settings";
import { formatDate } from "@/lib/format";
import { ConfirmSubmit, StateBadge } from "@/components/cms/ui";
import { deleteFromList } from "../list-actions";

export const metadata: Metadata = { title: "Articles" };

const STATES = [
  ["", "All"],
  ["published", "Published"],
  ["changes", "Unpublished changes"],
  ["scheduled", "Scheduled"],
  ["draft", "Drafts"],
] as const;

export default async function ArticlesPage({ searchParams }: PageProps<"/admin/articles">) {
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);
  const q = one(sp.q) ?? "";
  const state = one(sp.state) ?? "";
  const category = Number(one(sp.category)) || undefined;
  const page = Number(one(sp.page)) || 1;
  const [{ rows, total, pages }, { categories }, site] = await Promise.all([listArticles({ q, state, category, page }), editorOptions(), getSiteSettings()]);
  const link = (p: number) => `?${new URLSearchParams({ ...(q && { q }), ...(state && { state }), ...(category && { category: String(category) }), page: String(p) })}`;

  return (
    <>
      <div className="cms-head">
        <h1>Articles</h1>
        <Link className="cms-btn cms-btn-primary" href="/admin/articles/new/">
          New article
        </Link>
        {one(sp.deleted) && (
          <p className="cms-notice" data-tone="ok" style={{ marginTop: 0 }}>
            The article was deleted and is no longer on the public site.
          </p>
        )}
      </div>
      <form className="cms-toolbar" role="search">
        <input type="search" name="q" defaultValue={q} placeholder="Search by title or URL" aria-label="Search articles" />
        <select name="state" defaultValue={state} aria-label="Status">
          {STATES.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
        <select name="category" defaultValue={category ?? ""} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <button className="cms-btn" type="submit">
          Filter
        </button>
        <span className="cms-hint">{total} articles</span>
      </form>
      <table className="cms-table">
        <thead>
          <tr>
            <th>Title</th>
            <th>Status</th>
            <th>Category</th>
            <th>Published</th>
            <th className="cms-row-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="cms-title-cell">
                <Link href={`/admin/articles/${r.id}/`}>{r.title}</Link>
                <span className="cms-sub">/{r.slug}/</span>
              </td>
              <td>
                <StateBadge state={r.state} />
              </td>
              <td>{r.category ?? "—"}</td>
              <td>{r.publishedAt ? formatDate(r.publishedAt, site.editorialTimezone) : "—"}</td>
              <td className="cms-row-actions">
                <a className="cms-btn cms-btn-sm" href={`/admin/preview/article/${r.id}/`} target="_blank" rel="noopener">
                  Preview
                </a>
                <Link className="cms-btn cms-btn-sm" href={`/admin/articles/${r.id}/`}>
                  Edit
                </Link>
                <ConfirmSubmit
                  label="Delete"
                  title="Delete this article?"
                  body={`“${r.title}” will be removed from the public site and the CMS. Its address /${r.slug}/ becomes free for a new entry.`}
                  action={deleteFromList.bind(null, "article", r.id)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {rows.length === 0 && <p className="cms-empty">No articles match.</p>}
      {pages > 1 && (
        <nav className="cms-pager" aria-label="Pages">
          {page > 1 && (
            <Link className="cms-btn cms-btn-sm" href={link(page - 1)}>
              Previous
            </Link>
          )}
          <span>
            Page {page} of {pages}
          </span>
          {page < pages && (
            <Link className="cms-btn cms-btn-sm" href={link(page + 1)}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
