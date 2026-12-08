"use client";

import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { mediaPageAction, uploadAction } from "@/app/admin/(cms)/editor-actions";
import type { MediaItem } from "@/lib/cms/media";

/**
 * Pick an image from the library, or upload one, inside a modal dialog.
 * Used by the article editor (inline images, featured image) and author photos.
 */
export function MediaPicker({
  open,
  onClose,
  onPick,
  title = "Choose an image",
}: {
  open: boolean;
  onClose: () => void;
  onPick: (item: MediaItem) => void;
  title?: string;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: MediaItem[]; pages: number; total: number } | null>(null);
  const [selected, setSelected] = useState<MediaItem | null>(null);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);
  const [pending, start] = useTransition();
  const [over, setOver] = useState(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const load = useCallback((query: string, p: number) => {
    start(async () => {
      const r = await mediaPageAction(query, p);
      setData(r);
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    const t = setTimeout(() => load(q, page), 200);
    return () => clearTimeout(t);
  }, [open, q, page, load]);

  async function upload(files: FileList | File[]) {
    const list = Array.from(files);
    if (!list.length) return;
    const fd = new FormData();
    list.forEach((f) => fd.append("files", f));
    setMessage({ tone: "ok", text: `Uploading ${list.length} file${list.length > 1 ? "s" : ""}…` });
    const results = await uploadAction(fd);
    const failed = results.filter((r) => !r.ok);
    const done = results.filter((r): r is Extract<typeof r, { ok: true }> => r.ok);
    setMessage(
      failed.length
        ? { tone: "error", text: failed.map((f) => (f.ok ? "" : `${f.name} ${f.error}`)).join(" ") }
        : { tone: "ok", text: `Uploaded ${done.length} file${done.length > 1 ? "s" : ""}.` },
    );
    if (done[0]) setSelected(done[0].item);
    setQ("");
    setPage(1);
    load("", 1);
  }

  return (
    <dialog ref={ref} className="cms-dialog" onClose={onClose} onCancel={onClose}>
      <div className="cms-dialog-head">
        <h2>{title}</h2>
        <button type="button" className="cms-btn cms-btn-sm" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="cms-btn cms-btn-sm cms-btn-primary"
          disabled={!selected}
          onClick={() => selected && onPick(selected)}
        >
          Use this image
        </button>
      </div>
      <div className="cms-dialog-body">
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
          Drop images here or{" "}
          <label className="cms-btn-link" style={{ cursor: "pointer" }}>
            browse
            <input type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple hidden onChange={(e) => e.target.files && upload(e.target.files)} />
          </label>{" "}
          (JPEG, PNG, WebP, GIF or AVIF, up to 10 MB each)
        </div>
        {message && (
          <p className="cms-notice" data-tone={message.tone} role="status">
            {message.text}
          </p>
        )}
        <div className="cms-toolbar">
          <input
            type="search"
            placeholder="Search by file name, path or alt text"
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setPage(1);
            }}
            aria-label="Search images"
          />
          <span className="cms-hint">{pending ? "Loading…" : data ? `${data.total} images` : ""}</span>
        </div>
        <div className="cms-media-grid" role="listbox" aria-label="Images">
          {data?.items.map((m) => (
            <div key={m.id} className="cms-media-card" role="option" aria-selected={selected?.id === m.id}>
              <button
                type="button"
                className="cms-media-thumb"
                style={{ backgroundImage: `url("${m.url}")` }}
                onClick={() => setSelected(m)}
                onDoubleClick={() => onPick(m)}
                aria-label={m.alt || m.filename}
              />
              <div className="cms-media-meta">
                <strong>{m.filename}</strong>
                <span>{m.width && m.height ? `${m.width}×${m.height}` : m.mimeType}</span>
              </div>
            </div>
          ))}
        </div>
        {data && data.pages > 1 && (
          <div className="cms-pager">
            <button type="button" className="cms-btn cms-btn-sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Previous
            </button>
            <span>
              Page {page} of {data.pages}
            </span>
            <button type="button" className="cms-btn cms-btn-sm" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        )}
      </div>
    </dialog>
  );
}
