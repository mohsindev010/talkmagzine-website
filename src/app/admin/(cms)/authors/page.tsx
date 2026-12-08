import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { getAuthor, listAuthors } from "@/lib/cms/taxonomy";
import { ActionForm } from "@/components/cms/ActionForm";
import { ImageField } from "@/components/cms/ImageField";
import { ConfirmSubmit } from "@/components/cms/ui";
import { deleteAuthorAction, saveAuthorAction } from "../taxonomy-actions";

export const metadata: Metadata = { title: "Authors" };

export default async function AuthorsPage({ searchParams }: PageProps<"/admin/authors">) {
  await requireAdmin();
  const sp = await searchParams;
  const edit = sp.edit === "new" ? "new" : Number(sp.edit) || null;
  const [rows, current] = await Promise.all([listAuthors(), typeof edit === "number" ? getAuthor(edit) : Promise.resolve(null)]);

  return (
    <>
      <div className="cms-head">
        <h1>Authors</h1>
        <Link className="cms-btn cms-btn-primary" href="?edit=new" scroll={false}>
          New author
        </Link>
        <p>The byline and the author box at the end of each article use these details.</p>
      </div>
      {(edit === "new" || current) && (
        <section className="cms-panel" style={{ marginBottom: "1rem", maxWidth: "48rem" }}>
          <h2>{current ? `Edit ${current.name}` : "New author"}</h2>
          <ActionForm action={saveAuthorAction} afterSave="/admin/authors/?edit={id}" key={current?.id ?? "new"}>
            <input type="hidden" name="id" value={current?.id ?? ""} />
            <div className="cms-grid-2">
              <label className="cms-field">
                <span>Name</span>
                <input type="text" name="name" defaultValue={current?.name} required />
              </label>
              <label className="cms-field">
                <span>URL name</span>
                <input type="text" name="slug" defaultValue={current?.slug} placeholder="made from the name if empty" />
              </label>
            </div>
            <label className="cms-field">
              <span>Role</span>
              <input type="text" name="role" defaultValue={current?.editorialRole ?? ""} placeholder="e.g. Senior Editor" />
            </label>
            <ImageField name="portraitId" label="Photo" initial={current?.portrait ? { id: current.portrait.id, url: current.portrait.url } : null} />
            <label className="cms-field">
              <span>Bio</span>
              <textarea name="bio" rows={4} defaultValue={current?.bio ?? ""} />
            </label>
            <label className="cms-field">
              <span>Expertise</span>
              <input type="text" name="expertise" defaultValue={current?.expertise ?? ""} placeholder="e.g. celebrity profiles, business news" />
            </label>
            <label className="cms-field">
              <span>Links</span>
              <textarea name="links" rows={3} defaultValue={(current?.links ?? []).map((l) => `${l.label} | ${l.url}`).join("\n")} placeholder={"LinkedIn | https://www.linkedin.com/in/…\nX | https://x.com/…"} />
              <span className="cms-hint">One per line: Label | https://address</span>
            </label>
          </ActionForm>
        </section>
      )}
      <table className="cms-table">
        <thead>
          <tr>
            <th>Author</th>
            <th>Articles</th>
            <th className="cms-row-actions">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td className="cms-title-cell">
                <Link href={`?edit=${r.id}`} scroll={false}>
                  {r.name}
                </Link>
                <span className="cms-sub">{r.role ?? "No role set"}</span>
              </td>
              <td>{r.articles}</td>
              <td className="cms-row-actions">
                <Link className="cms-btn cms-btn-sm" href={`?edit=${r.id}`} scroll={false}>
                  Edit
                </Link>
                {r.articles === 0 && <ConfirmSubmit label="Delete" title={`Delete ${r.name}?`} body="This author has no articles." action={deleteAuthorAction.bind(null, r.id)} />}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
