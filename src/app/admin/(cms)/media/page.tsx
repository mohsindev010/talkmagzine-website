import type { Metadata } from "next";
import Link from "next/link";
import { requireAdmin } from "@/lib/cms/auth";
import { getMediaDetail, listMedia } from "@/lib/cms/media";
import { MediaDetailPanel, MediaUploader } from "./MediaClient";

export const metadata: Metadata = { title: "Media" };

export default async function MediaPage({ searchParams }: PageProps<"/admin/media">) {
  await requireAdmin();
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");
  const q = one(sp.q);
  const unused = one(sp.unused) === "1";
  const page = Number(one(sp.page)) || 1;
  const selectedId = Number(one(sp.id)) || null;
  const [list, detail] = await Promise.all([listMedia({ q, page, unused, perPage: 40 }), selectedId ? getMediaDetail(selectedId) : Promise.resolve(null)]);
  const href = (extra: Record<string, string | number | undefined>) => {
    const params = new URLSearchParams();
    const all = { q, unused: unused ? "1" : undefined, page, ...extra };
    for (const [k, v] of Object.entries(all)) if (v !== undefined && v !== "" && !(k === "page" && v === 1)) params.set(k, String(v));
    return `?${params}`;
  };

  return (
    <>
      <div className="cms-head">
        <h1>Media</h1>
        <p>Upload an image, then copy its path into an article, or pick it from the editor&apos;s Image button.</p>
      </div>
      <MediaUploader />
      {detail && <MediaDetailPanel key={detail.id} item={detail} closeHref={href({ id: undefined })} />}
      <form className="cms-toolbar" role="search" style={{ marginTop: "1rem" }}>
        <input type="search" name="q" defaultValue={q} placeholder="Search by file name, path or alt text" aria-label="Search images" />
        <label className="cms-check" style={{ alignItems: "center" }}>
          <input type="checkbox" name="unused" value="1" defaultChecked={unused} /> Not used as a featured image or author photo
        </label>
        <button className="cms-btn" type="submit">
          Search
        </button>
        <span className="cms-hint">{list.total} images</span>
      </form>
      <div className="cms-media-grid">
        {list.items.map((m) => (
          <div key={m.id} className="cms-media-card" aria-selected={m.id === selectedId}>
            <Link className="cms-media-thumb" href={href({ id: m.id })} style={{ backgroundImage: `url("${m.url}")` }} aria-label={`Edit ${m.filename}`} scroll={false} />
            <div className="cms-media-meta">
              <strong>{m.filename}</strong>
              <span>
                {m.width && m.height ? `${m.width}×${m.height}` : m.mimeType}
                {m.alt ? "" : " · no alt text"}
              </span>
            </div>
          </div>
        ))}
      </div>
      {list.items.length === 0 && <p className="cms-empty">No images match.</p>}
      {list.pages > 1 && (
        <nav className="cms-pager" aria-label="Pages">
          {page > 1 && (
            <Link className="cms-btn cms-btn-sm" href={href({ page: page - 1, id: undefined })}>
              Previous
            </Link>
          )}
          <span>
            Page {page} of {list.pages}
          </span>
          {page < list.pages && (
            <Link className="cms-btn cms-btn-sm" href={href({ page: page + 1, id: undefined })}>
              Next
            </Link>
          )}
        </nav>
      )}
    </>
  );
}
