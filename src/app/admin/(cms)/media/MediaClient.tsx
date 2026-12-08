"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { uploadAction } from "../editor-actions";
import { deleteMediaAction, renameMediaAction, updateMediaTextAction } from "./actions";
import type { MediaDetail } from "@/lib/cms/media";
import { ConfirmDialog, Toast, type ToastMsg } from "@/components/cms/ui";

export function MediaUploader() {
  const router = useRouter();
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const [pending, start] = useTransition();

  const upload = (files: FileList | File[]) =>
    start(async () => {
      const list = Array.from(files);
      if (!list.length) return;
      const fd = new FormData();
      list.forEach((f) => fd.append("files", f));
      const results = await uploadAction(fd);
      const ok = results.filter((r) => r.ok);
      const bad = results.filter((r): r is Extract<typeof r, { ok: false }> => !r.ok);
      setMsg(bad.length ? { tone: "error", text: `${ok.length} uploaded. Not uploaded: ${bad.map((b) => `${b.name} ${b.error}`).join(" ")}` } : { tone: "ok", text: `Uploaded ${ok.length} image${ok.length === 1 ? "" : "s"}.` });
      const first = results.find((r) => r.ok);
      router.push(first && first.ok ? `/admin/media/?id=${first.item.id}` : "/admin/media/");
      router.refresh();
    });

  return (
    <>
      <div
        className="cms-drop"
        data-over={over ? "" : undefined}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          upload(e.dataTransfer.files);
        }}
      >
        {pending ? (
          "Uploading…"
        ) : (
          <>
            Drop images here or{" "}
            <label className="cms-btn-link" style={{ cursor: "pointer" }}>
              choose files
              <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
            </label>
            . JPEG, PNG, WebP, GIF or AVIF, up to 10 MB each.
          </>
        )}
      </div>
      <Toast msg={msg} onDone={() => setMsg(null)} />
    </>
  );
}

export function MediaDetailPanel({ item, closeHref }: { item: MediaDetail; closeHref: string }) {
  const router = useRouter();
  const ext = item.url.match(/\.([a-z0-9]+)$/i)?.[1] ?? "";
  const currentName = item.url.startsWith("/uploads/") ? item.url.slice("/uploads/".length).replace(new RegExp(`\\.${ext}$`), "") : (item.url.split("/").pop() ?? "").replace(new RegExp(`\\.${ext}$`), "");
  const [name, setName] = useState(currentName);
  const [alt, setAlt] = useState(item.alt);
  const [caption, setCaption] = useState(item.caption ?? "");
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const used = item.usage.featured + item.usage.portraits + item.usage.inText;

  const copy = async (text: string) => {
    await navigator.clipboard.writeText(text);
    setMsg({ tone: "ok", text: `Copied ${text}` });
  };

  return (
    <section className="cms-panel" style={{ marginTop: "1rem" }} aria-label="Selected image">
      <div className="cms-media-detail">
        {/* eslint-disable-next-line @next/next/no-img-element -- CMS preview */}
        <img src={item.url} alt={item.alt} />
        <div className="cms-grid">
          <div className="cms-actions" style={{ justifyContent: "space-between" }}>
            <h2 style={{ wordBreak: "break-all" }}>{item.filename}</h2>
            <a className="cms-btn cms-btn-sm" href={closeHref}>
              Close
            </a>
          </div>
          <span className="cms-hint">
            {item.width && item.height ? `${item.width}×${item.height} px · ` : ""}
            {item.mimeType ?? ""}
            {item.byteSize ? ` · ${Math.round(item.byteSize / 1024)} KB` : ""}
            {item.uploaded ? " · uploaded in the CMS" : " · imported from WordPress"}
          </span>

          <div className="cms-field">
            <span>Path</span>
            <div className="cms-actions" style={{ flexWrap: "nowrap" }}>
              <span className="cms-hint">/uploads/</span>
              <input type="text" value={name} onChange={(e) => setName(e.target.value)} aria-label="File name" />
              <span className="cms-hint">.{ext}</span>
            </div>
            <div className="cms-actions">
              <button
                type="button"
                className="cms-btn cms-btn-sm cms-btn-primary"
                disabled={pending || name === currentName}
                onClick={() =>
                  start(async () => {
                    const r = await renameMediaAction(item.id, name);
                    setMsg(r.ok ? { tone: "ok", text: `Saved. The new path is ${r.url}. Earlier paths keep working.` } : { tone: "error", text: r.error });
                    router.refresh();
                  })
                }
              >
                Save path
              </button>
              <button type="button" className="cms-btn cms-btn-sm" onClick={() => copy(item.url)}>
                Copy path
              </button>
            </div>
          </div>

          <label className="cms-field">
            <span>Alt text</span>
            <input type="text" value={alt} onChange={(e) => setAlt(e.target.value)} placeholder="Describe the image for readers who can't see it" />
          </label>
          <label className="cms-field">
            <span>Caption / credit (optional)</span>
            <input type="text" value={caption} onChange={(e) => setCaption(e.target.value)} />
          </label>
          <div>
            <button
              type="button"
              className="cms-btn cms-btn-sm"
              disabled={pending || (alt === item.alt && caption === (item.caption ?? ""))}
              onClick={() =>
                start(async () => {
                  await updateMediaTextAction(item.id, alt, caption);
                  setMsg({ tone: "ok", text: "Alt text saved. New uses of this image get it; images already placed in articles keep their own alt text." });
                  router.refresh();
                })
              }
            >
              Save alt text
            </button>
          </div>

          <div className="cms-field">
            <span>All paths</span>
            <ul className="cms-paths">
              {item.paths.map((p) => (
                <li key={p.path}>
                  <span>{p.path}</span>
                  {p.current && <span className="cms-badge" data-state="published">current</span>}
                  {p.kind === "original" && <span className="cms-badge">old WordPress address</span>}
                  {p.kind !== "original" && (
                    <button type="button" className="cms-btn-link" onClick={() => copy(p.path)}>
                      copy
                    </button>
                  )}
                </li>
              ))}
            </ul>
            <span className="cms-hint">Every path here keeps working until you delete the image.</span>
          </div>

          <p className="cms-hint">
            Used as the featured image of {item.usage.featured} article{item.usage.featured === 1 ? "" : "s"}, {item.usage.portraits} author photo{item.usage.portraits === 1 ? "" : "s"}, and inside the text of {item.usage.inText} article
            {item.usage.inText === 1 ? "" : "s"}.
          </p>
          <div>
            <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => setConfirm(true)}>
              Delete image…
            </button>
          </div>
        </div>
      </div>
      <ConfirmDialog
        open={confirm}
        busy={pending}
        danger
        title="Delete this image?"
        confirmLabel="Delete image"
        body={
          <>
            <p>This removes the image and all its paths. It can&apos;t be undone.</p>
            {used > 0 && (
              <p className="cms-notice" data-tone="warn" style={{ marginTop: "0.6rem" }}>
                It is still in use: {item.usage.featured} featured image{item.usage.featured === 1 ? "" : "s"}, {item.usage.portraits} author photo{item.usage.portraits === 1 ? "" : "s"}, {item.usage.inText} article text
                {item.usage.inText === 1 ? "" : "s"}. Those places will lose the image.
              </p>
            )}
          </>
        }
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          start(async () => {
            await deleteMediaAction(item.id);
            setConfirm(false);
            router.push(closeHref);
            router.refresh();
          })
        }
      />
      <Toast msg={msg} onDone={() => setMsg(null)} />
    </section>
  );
}
