"use client";

import { useEffect, useRef } from "react";
import type { PublicState } from "@/lib/cms/editor-form";

const LABEL: Record<PublicState, string> = {
  draft: "Draft",
  published: "Published",
  scheduled: "Scheduled",
  changes: "Published · unpublished changes",
};

export function StateBadge({ state }: { state: PublicState }) {
  return (
    <span className="cms-badge" data-state={state}>
      {LABEL[state]}
    </span>
  );
}

export type ToastMsg = { tone: "ok" | "error" | "info"; text: string };

/** A short message in the corner. Errors stay until dismissed; others fade after a few seconds. */
export function Toast({ msg, onDone }: { msg: ToastMsg | null; onDone: () => void }) {
  useEffect(() => {
    if (!msg || msg.tone === "error") return;
    const t = setTimeout(onDone, 6000);
    return () => clearTimeout(t);
  }, [msg, onDone]);
  if (!msg) return null;
  return (
    <div className="cms-notice cms-toast" data-tone={msg.tone} role={msg.tone === "error" ? "alert" : "status"}>
      <span>{msg.text}</span>{" "}
      <button type="button" className="cms-btn-link" onClick={onDone} aria-label="Dismiss">
        ✕
      </button>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  body: React.ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="cms-dialog cms-dialog-small" onCancel={onCancel} onClose={onCancel}>
      <div className="cms-dialog-head">
        <h2>{title}</h2>
      </div>
      <div className="cms-dialog-body">
        <div>{body}</div>
        <div className="cms-actions" style={{ justifyContent: "flex-end" }}>
          <button type="button" className="cms-btn" onClick={onCancel} disabled={busy}>
            Cancel
          </button>
          <button type="button" className={`cms-btn ${danger ? "cms-btn-danger" : "cms-btn-primary"}`} onClick={onConfirm} disabled={busy} autoFocus>
            {busy ? "Working…" : confirmLabel}
          </button>
        </div>
      </div>
    </dialog>
  );
}

/** A button that asks before running a server action (used in list rows). */
export function ConfirmSubmit({ label, title, body, action, className }: { label: string; title: string; body: string; action: () => Promise<void>; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  return (
    <>
      <button type="button" className={className ?? "cms-btn cms-btn-sm cms-btn-danger"} onClick={() => ref.current?.showModal()}>
        {label}
      </button>
      <dialog ref={ref} className="cms-dialog cms-dialog-small">
        <div className="cms-dialog-head">
          <h2>{title}</h2>
        </div>
        <form
          className="cms-dialog-body"
          action={async () => {
            await action();
            ref.current?.close();
          }}
        >
          <p>{body}</p>
          <div className="cms-actions" style={{ justifyContent: "flex-end" }}>
            <button type="button" className="cms-btn" onClick={() => ref.current?.close()}>
              Cancel
            </button>
            <button type="submit" className="cms-btn cms-btn-danger">
              {label}
            </button>
          </div>
        </form>
      </dialog>
    </>
  );
}
