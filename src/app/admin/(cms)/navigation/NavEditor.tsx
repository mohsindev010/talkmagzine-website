"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { ChromeDraft, NavLink } from "@/lib/content/settings";
import { ConfirmDialog, Toast, type ToastMsg } from "@/components/cms/ui";
import { discardNavDraftAction, publishNavAction, saveNavDraftAction } from "../settings-actions";

function move<T>(list: T[], i: number, d: number): T[] {
  const out = [...list];
  const j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

function Links({ links, onChange, addLabel = "Add link" }: { links: NavLink[]; onChange: (l: NavLink[]) => void; addLabel?: string }) {
  const set = (i: number, patch: Partial<NavLink>) => onChange(links.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  return (
    <div className="cms-rows">
      {links.map((l, i) => (
        <div key={i} className="cms-row">
          <input type="text" value={l.label} placeholder="Label" aria-label="Label" onChange={(e) => set(i, { label: e.target.value })} />
          <input type="text" value={l.href} placeholder="/category/… or https://…" aria-label="Address" onChange={(e) => set(i, { href: e.target.value })} />
          <div className="cms-row-tools">
            <button type="button" className="cms-btn cms-btn-sm" onClick={() => onChange(move(links, i, -1))} disabled={i === 0} aria-label="Move up">
              ↑
            </button>
            <button type="button" className="cms-btn cms-btn-sm" onClick={() => onChange(move(links, i, 1))} disabled={i === links.length - 1} aria-label="Move down">
              ↓
            </button>
            <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => onChange(links.filter((_, j) => j !== i))} aria-label="Remove">
              ✕
            </button>
          </div>
        </div>
      ))}
      <div>
        <button type="button" className="cms-btn cms-btn-sm" onClick={() => onChange([...links, { label: "", href: "" }])}>
          + {addLabel}
        </button>
      </div>
    </div>
  );
}

export function NavEditor({ initial, hasDraft }: { initial: ChromeDraft; hasDraft: boolean }) {
  const router = useRouter();
  const [d, setD] = useState(initial);
  const [saved, setSaved] = useState(JSON.stringify(initial));
  const [draft, setDraft] = useState(hasDraft);
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [pending, start] = useTransition();
  const nav = d.navigation;
  const setNav = (patch: Partial<ChromeDraft["navigation"]>) => setD({ ...d, navigation: { ...nav, ...patch } });
  const setSite = (patch: Partial<ChromeDraft["site"]>) => setD({ ...d, site: { ...d.site, ...patch } });
  const dirty = JSON.stringify(d) !== saved;

  const act = (fn: typeof saveNavDraftAction, isDraft: boolean) =>
    start(async () => {
      const r = await fn(d);
      setMsg({ tone: r.ok ? "ok" : "error", text: r.message });
      if (r.ok) {
        setSaved(JSON.stringify(d));
        setDraft(isDraft);
        router.refresh();
      }
    });

  return (
    <>
      <div className="cms-editor-bar">
        <div className="cms-editor-status">
          <span className="cms-badge" data-state={draft ? "changes" : "published"}>
            {draft ? "Draft not published" : "Published"}
          </span>
          <span>{pending ? "Saving…" : dirty ? "Unsaved changes" : ""}</span>
        </div>
        {draft && (
          <button type="button" className="cms-btn" onClick={() => setConfirm(true)} disabled={pending}>
            Discard draft
          </button>
        )}
        <button type="button" className="cms-btn" onClick={() => act(saveNavDraftAction, true)} disabled={pending}>
          Save draft
        </button>
        <button type="button" className="cms-btn cms-btn-accent" onClick={() => act(publishNavAction, false)} disabled={pending}>
          Publish navigation
        </button>
      </div>

      <div className="cms-grid">
        <section className="cms-panel cms-grid">
          <h2>Main menu</h2>
          <p className="cms-hint">An item with sub-links becomes a dropdown. A link to /tools/ is styled as the Tools button.</p>
          {nav.primary.map((item, i) => (
            <div key={i} className="cms-group">
              <div className="cms-row">
                <input type="text" value={item.label} placeholder="Label" aria-label="Menu label" onChange={(e) => setNav({ primary: nav.primary.map((p, j) => (j === i ? { ...p, label: e.target.value } : p)) })} />
                <input
                  type="text"
                  value={item.children.length ? "" : item.href}
                  disabled={item.children.length > 0}
                  placeholder={item.children.length ? "Dropdown (uses the sub-links)" : "/category/… or https://…"}
                  aria-label="Menu address"
                  onChange={(e) => setNav({ primary: nav.primary.map((p, j) => (j === i ? { ...p, href: e.target.value } : p)) })}
                />
                <div className="cms-row-tools">
                  <button type="button" className="cms-btn cms-btn-sm" onClick={() => setNav({ primary: move(nav.primary, i, -1) })} disabled={i === 0} aria-label="Move up">
                    ↑
                  </button>
                  <button type="button" className="cms-btn cms-btn-sm" onClick={() => setNav({ primary: move(nav.primary, i, 1) })} disabled={i === nav.primary.length - 1} aria-label="Move down">
                    ↓
                  </button>
                  <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => setNav({ primary: nav.primary.filter((_, j) => j !== i) })} aria-label="Remove">
                    ✕
                  </button>
                </div>
              </div>
              <div className="cms-sub-rows">
                <Links links={item.children} addLabel="Add sub-link" onChange={(children) => setNav({ primary: nav.primary.map((p, j) => (j === i ? { ...p, children } : p)) })} />
              </div>
            </div>
          ))}
          <div>
            <button type="button" className="cms-btn cms-btn-sm" onClick={() => setNav({ primary: [...nav.primary, { label: "", href: "", children: [] }] })}>
              + Add menu item
            </button>
          </div>
        </section>

        <div className="cms-grid-2">
          <section className="cms-panel cms-grid">
            <h2>Top bar, left</h2>
            <p className="cms-hint">Joined with “&amp;”.</p>
            <Links links={nav.utilityLeft} onChange={(utilityLeft) => setNav({ utilityLeft })} />
          </section>
          <section className="cms-panel cms-grid">
            <h2>Top bar, right</h2>
            <Links links={nav.utilityRight} onChange={(utilityRight) => setNav({ utilityRight })} />
          </section>
        </div>

        <section className="cms-panel cms-grid">
          <h2>Footer columns</h2>
          <p className="cms-hint">“Recent Stories” is filled automatically after these columns.</p>
          <div className="cms-grid-2">
            {nav.footerColumns.map((col, i) => (
              <div key={i} className="cms-group">
                <div className="cms-actions" style={{ flexWrap: "nowrap" }}>
                  <input type="text" value={col.title} aria-label="Column title" placeholder="Column title" onChange={(e) => setNav({ footerColumns: nav.footerColumns.map((c, j) => (j === i ? { ...c, title: e.target.value } : c)) })} />
                  <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => setNav({ footerColumns: nav.footerColumns.filter((_, j) => j !== i) })}>
                    Remove column
                  </button>
                </div>
                <Links links={col.links} onChange={(links) => setNav({ footerColumns: nav.footerColumns.map((c, j) => (j === i ? { ...c, links } : c)) })} />
              </div>
            ))}
          </div>
          <div>
            <button type="button" className="cms-btn cms-btn-sm" onClick={() => setNav({ footerColumns: [...nav.footerColumns, { title: "New column", links: [] }] })}>
              + Add column
            </button>
          </div>
        </section>

        <section className="cms-panel cms-grid" style={{ maxWidth: "52rem" }}>
          <h2>Footer contact &amp; social</h2>
          <label className="cms-field">
            <span>Tagline</span>
            <textarea rows={2} value={d.site.tagline} onChange={(e) => setSite({ tagline: e.target.value })} />
          </label>
          <div className="cms-grid-2">
            <label className="cms-field">
              <span>Contact email</span>
              <input type="email" value={d.site.contactEmail ?? ""} onChange={(e) => setSite({ contactEmail: e.target.value })} placeholder="Leave empty to hide" />
            </label>
            <label className="cms-field">
              <span>Postal address</span>
              <input type="text" value={d.site.postalAddress ?? ""} onChange={(e) => setSite({ postalAddress: e.target.value })} placeholder="Leave empty to hide" />
            </label>
          </div>
          <div className="cms-field">
            <span>Social links</span>
            <Links
              links={d.site.social.map((x) => ({ label: x.label, href: x.url }))}
              addLabel="Add social link"
              onChange={(l) => setSite({ social: l.map((x) => ({ label: x.label, url: x.href })) })}
            />
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={confirm}
        title="Discard the navigation draft?"
        body="Your unpublished menu changes are thrown away. The editor will show what is live."
        confirmLabel="Discard"
        danger
        busy={pending}
        onCancel={() => setConfirm(false)}
        onConfirm={() =>
          start(async () => {
            await discardNavDraftAction();
            window.location.reload();
          })
        }
      />
      <Toast msg={msg} onDone={() => setMsg(null)} />
    </>
  );
}
