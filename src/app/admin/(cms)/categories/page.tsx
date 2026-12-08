import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { listCategories } from "@/lib/cms/taxonomy";
import { ActionForm } from "@/components/cms/ActionForm";
import { ConfirmSubmit } from "@/components/cms/ui";
import { deleteCategoryAction, saveCategoryAction } from "../taxonomy-actions";

export const metadata: Metadata = { title: "Categories" };

export default async function CategoriesPage({ searchParams }: PageProps<"/admin/categories">) {
  await requireAdmin();
  const [rows, sp] = await Promise.all([listCategories(), searchParams]);
  const edit = sp.edit === "new" ? "new" : Number(sp.edit) || null;
  const current = typeof edit === "number" ? rows.find((r) => r.id === edit) : undefined;

  return (
    <>
      <div className="cms-head">
        <h1>Categories</h1>
        <Link className="cms-btn cms-btn-primary" href="?edit=new" scroll={false}>
          New category
        </Link>
        <p>Each category has a page at /category/name/. Header and footer menus are set under Header &amp; footer.</p>
      </div>
      {(edit === "new" || current) && (
        <section className="cms-panel" style={{ marginBottom: "1rem", maxWidth: "48rem" }}>
          <h2>{current ? `Edit “${current.name}”` : "New category"}</h2>
          <ActionForm action={saveCategoryAction} afterSave="/admin/categories/?edit={id}" key={current?.id ?? "new"}>
            <input type="hidden" name="id" value={current?.id ?? ""} />
            <div className="cms-grid-2">
              <label className="cms-field">
                <span>Name</span>
                <input type="text" name="name" defaultValue={current?.name} required />
              </label>
              <label className="cms-field">
                <span>URL name</span>
                <input type="text" name="slug" defaultValue={current?.slug} placeholder="made from the name if empty" />
                <span className="cms-hint">Changing it changes the category page address.</span>
              </label>
            </div>
            <label className="cms-field">
              <span>Description</span>
              <textarea name="description" rows={3} defaultValue={current?.description ?? ""} />
              <span className="cms-hint">Shown at the top of the category page.</span>
            </label>
            <div className="cms-grid-2">
              <label className="cms-field">
                <span>SEO title</span>
                <input type="text" name="seoTitle" defaultValue={current?.seoTitle ?? ""} />
              </label>
              <label className="cms-field">
                <span>Order</span>
                <input type="number" name="displayOrder" defaultValue={current?.displayOrder ?? 0} />
              </label>
            </div>
            <label className="cms-field">
              <span>Meta description</span>
              <textarea name="seoDescription" rows={2} defaultValue={current?.seoDescription ?? ""} />
            </label>
            <label className="cms-check">
              <input type="checkbox" name="indexable" defaultChecked={current?.indexable ?? true} /> Let search engines index this category page
            </label>
          </ActionForm>
        </section>
      )}
      <table className="cms-table">
        <thead>
          <tr>
            <th>Name</th>
            <th>Articles</th>
            <th className="cms-row-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} aria-current={r.id === edit ? "true" : undefined}>
              <td className="cms-title-cell">
                <Link href={`?edit=${r.id}`} scroll={false}>
                  {r.name}
                </Link>
                <span className="cms-sub">/category/{r.slug}/</span>
              </td>
              <td>{r.articles}</td>
              <td className="cms-row-actions">
                <a className="cms-btn cms-btn-sm" href={`/category/${r.slug}/`} target="_blank" rel="noopener">
                  View
                </a>
                <Link className="cms-btn cms-btn-sm" href={`?edit=${r.id}`} scroll={false}>
                  Edit
                </Link>
                <ConfirmSubmit
                  label="Delete"
                  title={`Delete “${r.name}”?`}
                  body={r.articles ? `${r.articles} articles use it. They stay published and will show no category.` : "No articles use it."}
                  action={deleteCategoryAction.bind(null, r.id)}
                />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
