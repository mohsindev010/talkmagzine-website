"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  deleteAction,
  discardDraftAction,
  publishAction,
  revisionFormAction,
  revisionsAction,
  saveDraftAction,
  searchArticlesAction,
  unpublishAction,
} from "@/app/admin/(cms)/editor-actions";
import type { ArticleOption, EditorData, RevisionItem } from "@/lib/cms/content";
import { FIELD_TAB, MAX_RELATED, SCHEMA_TYPES, slugFromTitle, type EditorForm, type PublicState, type SchemaType } from "@/lib/cms/editor-form";
import { parseFaqText } from "@/lib/cms/faq";
import { checkJsonLd } from "@/lib/cms/jsonld";
import { fromZonedInput } from "@/lib/cms/zoned";
import type { MediaItem } from "@/lib/cms/media";
import { RichEditor } from "./RichEditor";
import { MediaPicker } from "./MediaPicker";
import { ConfirmDialog, StateBadge, Toast, type ToastMsg } from "./ui";

type Option = { id: number; name: string };

export type EditorProps = {
  data: EditorData;
  categories: Option[];
  tags: Option[];
  authors: Option[];
  featured: MediaItem | null;
  related: ArticleOption[];
  timeZone: string;
  siteUrl: string;
  siteName: string;
};

const ARTICLE_TABS = [
  ["content", "Content"],
  ["details", "Details"],
  ["faqs", "FAQs"],
  ["seo", "SEO"],
  ["schema", "Schema"],
  ["related", "Related stories"],
  ["history", "History"],
] as const;
const PAGE_TABS = ARTICLE_TABS.filter(([k]) => !["details", "related"].includes(k));

export function ContentEditor(props: EditorProps) {
  const { data, timeZone, siteUrl } = props;
  const kind = data.kind;
  const router = useRouter();
  const [form, setForm] = useState<EditorForm>(data.form);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(data.form));
  const [meta, setMeta] = useState({ id: data.id, state: data.state, path: data.path, hasDraft: data.hasDraft, savedAt: data.draftSavedAt ?? data.updatedAt });
  const [tab, setTab] = useState<string>("content");
  const [toast, setToast] = useState<ToastMsg | null>(null);
  const [errorField, setErrorField] = useState<keyof EditorForm | null>(null);
  const [busy, startBusy] = useTransition();
  const [confirm, setConfirm] = useState<null | "delete" | "unpublish" | "discard">(null);
  const [editorKey, setEditorKey] = useState(0);
  const [slugTouched, setSlugTouched] = useState(!!data.id);
  const [featured, setFeatured] = useState<MediaItem | null>(props.featured);
  const [relatedOptions, setRelatedOptions] = useState<ArticleOption[]>(props.related);

  const dirty = JSON.stringify(form) !== savedJson;
  const set = useCallback(<K extends keyof EditorForm>(key: K, value: EditorForm[K]) => {
    setForm((f) => ({ ...f, [key]: value }));
    setErrorField((e) => (e === key ? null : e));
  }, []);

  // New items: the address follows the title until the editor changes it.
  const setTitle = (title: string) => {
    setForm((f) => ({ ...f, title, ...(!slugTouched && !data.lockedPath ? { slug: slugFromTitle(title) } : {}) }));
    setErrorField((e) => (e === "title" ? null : e));
  };

  // A clock for the Schedule/Publish label, refreshed every half minute.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  const faq = useMemo(() => parseFaqText(form.faqText), [form.faqText]);
  const schema = useMemo(() => checkJsonLd(form.schemaText), [form.schemaText]);
  const future = kind === "article" && (fromZonedInput(form.publishAt, timeZone)?.getTime() ?? 0) > now + 60_000;

  const run = (fn: () => Promise<void>) => startBusy(fn);

  const save = (mode: "draft" | "publish", then?: (id: number) => void) =>
    run(async () => {
      const action = mode === "draft" ? saveDraftAction : publishAction;
      const r = await action(kind, meta.id, form);
      if (!r.ok) {
        setToast({ tone: "error", text: r.error });
        if (r.field) {
          setErrorField(r.field);
          setTab(FIELD_TAB[r.field] ?? "content");
        }
        return;
      }
      const savedForm = { ...form, slug: r.path.replace(/^\/|\/$/g, "") };
      setForm(savedForm);
      setSavedJson(JSON.stringify(savedForm));
      setMeta({ id: r.id, state: r.state, path: r.path, hasDraft: mode === "draft" && (r.state !== "draft"), savedAt: r.savedAt });
      setSlugTouched(true);
      setToast({ tone: "ok", text: r.message });
      // A new item now has an address: update the URL in place so the editor (and this
      // message) stays on screen instead of reloading as a different route.
      if (!meta.id) window.history.replaceState(null, "", `/admin/${kind === "article" ? "articles" : "pages"}/${r.id}/`);
      else router.refresh();
      then?.(r.id);
    });

  const preview = () => {
    const open = (id: number) => window.open(`/admin/preview/${kind}/${id}/`, "_blank", "noopener");
    if (dirty || !meta.id) save("draft", open);
    else open(meta.id);
  };

  // Ctrl/Cmd+S saves a draft.
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  });
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveRef.current("draft");
      }
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, []);

  const doConfirm = () =>
    run(async () => {
      const id = meta.id!;
      if (confirm === "delete") {
        const r = await deleteAction(kind, id);
        if (!r.ok) {
          setToast({ tone: "error", text: r.error ?? "Could not delete." });
          setConfirm(null);
          return;
        }
        setSavedJson(JSON.stringify(form));
        router.push(`/admin/${kind === "article" ? "articles" : "pages"}/?deleted=1`);
        return;
      }
      if (confirm === "unpublish") {
        const r = await unpublishAction(kind, id);
        setToast(r.ok ? { tone: "ok", text: r.message } : { tone: "error", text: r.error });
        if (r.ok) setMeta((m) => ({ ...m, state: "draft", hasDraft: false }));
        router.refresh();
      }
      if (confirm === "discard") {
        await discardDraftAction(kind, id);
        window.location.reload();
      }
      setConfirm(null);
    });

  const tabs = kind === "article" ? ARTICLE_TABS : PAGE_TABS;
  const tabHasError = (t: string) =>
    (errorField && FIELD_TAB[errorField] === t) || (t === "faqs" && faq.problems.length > 0) || (t === "schema" && !schema.ok);
  const publishLabel = future ? "Schedule" : meta.state === "draft" ? "Publish" : meta.state === "scheduled" ? "Update schedule" : "Publish changes";
  const listHref = `/admin/${kind === "article" ? "articles" : "pages"}/`;
  const live = meta.state === "published" || meta.state === "changes";

  return (
    <>
      <div className="cms-editor-bar">
        <div className="cms-editor-status">
          <a href={listHref}>← {kind === "article" ? "Articles" : "Pages"}</a>
          <StateBadge state={meta.state} />
          <span>{busy ? "Saving…" : dirty ? "Unsaved changes" : meta.savedAt ? `Saved ${stamp(meta.savedAt, timeZone)}` : "Not saved yet"}</span>
          {live && (
            <a href={meta.path} target="_blank" rel="noopener">
              View live ↗
            </a>
          )}
        </div>
        <button type="button" className="cms-btn" onClick={preview} disabled={busy}>
          Preview
        </button>
        <button type="button" className="cms-btn" onClick={() => save("draft")} disabled={busy} title="Ctrl+S">
          Save draft
        </button>
        <button type="button" className="cms-btn cms-btn-accent" onClick={() => save("publish")} disabled={busy}>
          {publishLabel}
        </button>
        {meta.id && (
          <details className="cms-picker">
            <summary className="cms-btn" style={{ listStyle: "none" }}>
              More ▾
            </summary>
            <div className="cms-picker-list" style={{ left: "auto", width: "15rem" }}>
              {meta.hasDraft && (
                <button type="button" onClick={() => setConfirm("discard")}>
                  Discard unpublished changes
                </button>
              )}
              {live && !data.lockedPath && (
                <button type="button" onClick={() => setConfirm("unpublish")}>
                  Unpublish (take off the site)
                </button>
              )}
              {!data.lockedPath && (
                <button type="button" onClick={() => setConfirm("delete")} style={{ color: "var(--cms-danger)" }}>
                  Delete…
                </button>
              )}
            </div>
          </details>
        )}
      </div>

      {meta.state === "changes" && (
        <p className="cms-notice" data-tone="warn" style={{ marginBottom: "1rem" }}>
          You are editing a saved draft. The public site still shows the published version until you choose <strong>Publish changes</strong>.
        </p>
      )}

      <div className="cms-tabs" role="tablist">
        {tabs.map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
            {label}
            {key === "faqs" && faq.faqs.length > 0 && ` (${faq.faqs.length})`}
            {tabHasError(key) && <span className="cms-dot" aria-label="needs attention" />}
          </button>
        ))}
      </div>

      <div hidden={tab !== "content"} className="cms-grid">
        <label className="cms-field">
          <span className="visually-hidden">Title</span>
          <input
            type="text"
            className="cms-title-input"
            placeholder={kind === "article" ? "Article title" : "Page title"}
            value={form.title}
            onChange={(e) => setTitle(e.target.value)}
            aria-invalid={errorField === "title" || undefined}
          />
        </label>
        <div className="cms-slug">
          <span>
            {siteUrl.replace(/^https?:\/\//, "")}/
          </span>
          {data.lockedPath ? (
            <strong>{data.path.replace(/^\/|\/$/g, "")}</strong>
          ) : (
            <input
              type="text"
              value={form.slug}
              aria-label="URL address"
              onChange={(e) => {
                setSlugTouched(true);
                set("slug", e.target.value.toLowerCase().replace(/\s+/g, "-"));
              }}
              aria-invalid={errorField === "slug" || undefined}
            />
          )}
          <span>/</span>
          {live && form.slug !== meta.path.replace(/^\/|\/$/g, "") && !data.lockedPath && (
            <span className="cms-hint cms-hint-warn">&nbsp;The old address will redirect to the new one when you publish.</span>
          )}
        </div>
        {kind === "article" && (
          <label className="cms-field">
            <span>Summary</span>
            <textarea rows={2} value={form.summary} onChange={(e) => set("summary", e.target.value)} placeholder="One or two sentences for story cards and search results." />
            <span className="cms-hint">Shown on story cards. Under the headline the meta description (SEO tab) is used first.</span>
          </label>
        )}
        <div aria-invalid={errorField === "bodyHtml" || undefined}>
          <RichEditor key={editorKey} initialHtml={form.bodyHtml} onChange={(html) => set("bodyHtml", html)} placeholder="Start writing…" />
        </div>
      </div>

      {kind === "article" && (
        <div hidden={tab !== "details"} className="cms-grid-2">
          <section className="cms-panel cms-grid">
            <h2>Organisation</h2>
            <label className="cms-field">
              <span>Category</span>
              <select value={form.categoryId ?? ""} onChange={(e) => set("categoryId", e.target.value ? Number(e.target.value) : null)}>
                <option value="">— No category —</option>
                {props.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <TagInput all={props.tags} ids={form.tagIds} added={form.newTags} onChange={(ids, added) => setForm((f) => ({ ...f, tagIds: ids, newTags: added }))} />
            <fieldset className="cms-field" style={{ border: 0, padding: 0, margin: 0 }}>
              <legend className="cms-label">Author</legend>
              {props.authors.map((a) => (
                <label key={a.id} className="cms-check">
                  <input
                    type="checkbox"
                    checked={form.authorIds.includes(a.id)}
                    onChange={(e) => set("authorIds", e.target.checked ? [...form.authorIds, a.id] : form.authorIds.filter((x) => x !== a.id))}
                  />
                  {a.name}
                </label>
              ))}
              {props.authors.length === 0 && <span className="cms-hint">No authors yet. Add one under Authors.</span>}
            </fieldset>
          </section>

          <section className="cms-panel cms-grid">
            <h2>Featured image</h2>
            <FeaturedImage
              item={featured}
              onChange={(m) => {
                setFeatured(m);
                set("featuredMediaId", m?.id ?? null);
              }}
            />
          </section>

          <section className="cms-panel cms-grid">
            <h2>Publishing</h2>
            <label className="cms-field">
              <span>Publish date and time</span>
              <input type="datetime-local" value={form.publishAt} onChange={(e) => set("publishAt", e.target.value)} aria-invalid={errorField === "publishAt" || undefined} />
              <span className="cms-hint">
                In {timeZone} time. Leave empty to use the moment you publish. A future date schedules the article: it appears on the site by itself at that time.
              </span>
            </label>
            <label className="cms-field">
              <span>Article type (for search engines)</span>
              <select value={form.schemaType} onChange={(e) => set("schemaType", e.target.value as SchemaType)}>
                {SCHEMA_TYPES.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </label>
            <label className="cms-field">
              <span>Disclosure</span>
              <textarea rows={2} value={form.disclosure} onChange={(e) => set("disclosure", e.target.value)} placeholder="For example: this article contains sponsored links." />
              <span className="cms-hint">Shown above the article text when filled in.</span>
            </label>
          </section>
        </div>
      )}

      <div hidden={tab !== "faqs"} className="cms-grid-2">
        <section className="cms-panel cms-grid">
          <h2>FAQs</h2>
          <p className="cms-hint">
            Paste each question on its own line with the answer underneath. Leave a blank line between pairs. They appear under the {kind} and are published as FAQ schema (JSON-LD).
          </p>
          <textarea
            rows={18}
            value={form.faqText}
            onChange={(e) => set("faqText", e.target.value)}
            placeholder={"How old is Taylor Swift?\nTaylor Swift was born on 13 December 1989.\n\nWhere was she born?\nWest Reading, Pennsylvania."}
            aria-invalid={errorField === "faqText" || faq.problems.length > 0 || undefined}
          />
        </section>
        <section className="cms-panel cms-grid">
          <h2>Preview ({faq.faqs.length} found)</h2>
          {faq.problems.map((p) => (
            <p key={p} className="cms-notice" data-tone="warn">
              {p}
            </p>
          ))}
          {faq.faqs.length === 0 && !faq.problems.length && <p className="cms-hint">Nothing yet. Detected questions appear here as you type.</p>}
          <div className="cms-faq-preview">
            {faq.faqs.map((f, i) => (
              <div key={i}>
                <strong>{f.q}</strong>
                {f.a}
              </div>
            ))}
          </div>
        </section>
      </div>

      <div hidden={tab !== "seo"} className="cms-grid-2">
        <section className="cms-panel cms-grid">
          <h2>Search engines</h2>
          <Counted label="SEO title" value={form.seoTitle} max={60} onChange={(v) => set("seoTitle", v)} placeholder={form.title} hint="Leave empty to use the title." />
          <Counted
            label="Meta description"
            value={form.seoDescription}
            max={160}
            rows={3}
            onChange={(v) => set("seoDescription", v)}
            placeholder={form.summary}
            hint={kind === "article" ? "Also shown under the headline on the article page." : undefined}
          />
          {kind === "article" && (
            <label className="cms-field">
              <span>Canonical URL</span>
              <input type="url" value={form.canonicalOverride} onChange={(e) => set("canonicalOverride", e.target.value)} placeholder={`${siteUrl}${meta.path}`} aria-invalid={errorField === "canonicalOverride" || undefined} />
              <span className="cms-hint">Only if this article first appeared elsewhere. Leave empty normally.</span>
            </label>
          )}
          <label className="cms-check">
            <input type="checkbox" checked={form.noindex} onChange={(e) => set("noindex", e.target.checked)} />
            Hide from search engines (noindex)
          </label>
        </section>
        <section className="cms-panel cms-grid">
          <h2>Google preview</h2>
          <div className="cms-serp">
            <div className="cms-serp-url">
              {siteUrl.replace(/^https?:\/\//, "")} › {form.slug}
            </div>
            <div className="cms-serp-title">{truncate(`${form.seoTitle || form.title || "Title"} | ${props.siteName}`, 65)}</div>
            <div className="cms-serp-desc">{truncate(form.seoDescription || form.summary || "Add a meta description to control this text.", 165)}</div>
          </div>
        </section>
      </div>

      <div hidden={tab !== "schema"} className="cms-grid-2">
        <section className="cms-panel cms-grid">
          <h2>Custom schema (JSON-LD)</h2>
          <textarea
            className="cms-code"
            value={form.schemaText}
            spellCheck={false}
            onChange={(e) => set("schemaText", e.target.value)}
            placeholder={'{\n  "@context": "https://schema.org",\n  "@type": "HowTo",\n  "name": "…"\n}'}
            aria-invalid={!schema.ok || undefined}
          />
          {schema.ok ? (
            <p className="cms-notice" data-tone={schema.value ? "ok" : "info"}>
              {schema.value ? `Valid. ${schema.value.length} item${schema.value.length > 1 ? "s" : ""}: ${schema.value.map((x) => String(x["@type"] ?? "@graph")).join(", ")}.` : "Empty. Paste JSON-LD to add it to this page."}
            </p>
          ) : (
            <p className="cms-notice" data-tone="error">
              {schema.error}
            </p>
          )}
        </section>
        <section className="cms-panel cms-grid">
          <h2>Already on this page</h2>
          <ul className="cms-grid" style={{ gap: "0.4rem" }}>
            {kind === "article" && <li>✓ {form.schemaType}: headline, dates, author, image, publisher</li>}
            {kind === "article" && <li>✓ BreadcrumbList: Home › category</li>}
            {faq.faqs.length > 0 && <li>✓ FAQPage: {faq.faqs.length} questions from the FAQs tab</li>}
          </ul>
          <p className="cms-hint">Your schema is added after these. If you add your own FAQPage, it replaces the one made from the FAQs tab.</p>
        </section>
      </div>

      {kind === "article" && (
        <div hidden={tab !== "related"}>
          <RelatedPicker
            ids={form.relatedIds}
            options={relatedOptions}
            excludeId={meta.id}
            onChange={(ids, opts) => {
              set("relatedIds", ids);
              setRelatedOptions(opts);
            }}
          />
        </div>
      )}

      <div hidden={tab !== "history"}>
        {tab === "history" && (
          <History
            kind={kind}
            id={meta.id}
            timeZone={timeZone}
            onLoad={async (revId, when) => {
              const f = await revisionFormAction(kind, meta.id!, revId);
              if (!f) return setToast({ tone: "error", text: "That version can't be loaded." });
              setForm(f);
              setEditorKey((k) => k + 1);
              setTab("content");
              setToast({ tone: "info", text: `Loaded the version from ${when}. Save or publish to keep it.` });
            }}
          />
        )}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        busy={busy}
        title={confirm === "delete" ? `Delete this ${kind}?` : confirm === "unpublish" ? `Unpublish this ${kind}?` : "Discard unpublished changes?"}
        body={
          confirm === "delete"
            ? `“${form.title}” will be removed from the public site and the CMS. Its address ${meta.path} becomes free; a new entry can reuse it once that entry is published.`
            : confirm === "unpublish"
              ? `“${form.title}” will be taken off the public site now. It stays here as a draft.`
              : "Your saved draft will be thrown away and the editor will show the published version."
        }
        confirmLabel={confirm === "delete" ? "Delete" : confirm === "unpublish" ? "Unpublish" : "Discard"}
        danger={confirm !== "unpublish"}
        onConfirm={doConfirm}
        onCancel={() => setConfirm(null)}
      />
      <Toast msg={toast} onDone={() => setToast(null)} />
    </>
  );
}

/** Same text on the server and in the browser (fixed locale and time zone), so hydration matches. */
const stamp = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-GB", { timeZone, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));

const truncate = (s: string, n: number) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function Counted({ label, value, max, onChange, placeholder, hint, rows }: { label: string; value: string; max: number; onChange: (v: string) => void; placeholder?: string; hint?: string; rows?: number }) {
  const over = value.length > max;
  return (
    <label className="cms-field">
      <span style={{ display: "flex", justifyContent: "space-between" }}>
        {label}
        <span className="cms-count cms-hint" data-over={over ? "" : undefined}>
          {value.length}/{max}
        </span>
      </span>
      {rows ? <textarea rows={rows} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} /> : <input type="text" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} />}
      {hint && <span className="cms-hint">{hint}</span>}
    </label>
  );
}

function TagInput({ all, ids, added, onChange }: { all: Option[]; ids: number[]; added: string[]; onChange: (ids: number[], added: string[]) => void }) {
  const [text, setText] = useState("");
  const byId = new Map(all.map((t) => [t.id, t.name]));
  const add = (raw: string) => {
    const name = raw.replace(/,/g, " ").replace(/\s+/g, " ").trim();
    if (!name) return;
    const existing = all.find((t) => t.name.toLowerCase() === name.toLowerCase());
    if (existing) {
      if (!ids.includes(existing.id)) onChange([...ids, existing.id], added);
    } else if (!added.some((a) => a.toLowerCase() === name.toLowerCase())) onChange(ids, [...added, name]);
    setText("");
  };
  return (
    <div className="cms-field">
      <span>Tags</span>
      <div className="cms-chips">
        {ids.map((id) => (
          <span key={id} className="cms-chip">
            {byId.get(id) ?? `#${id}`}
            <button type="button" aria-label={`Remove ${byId.get(id)}`} onClick={() => onChange(ids.filter((x) => x !== id), added)}>
              ×
            </button>
          </span>
        ))}
        {added.map((name) => (
          <span key={name} className="cms-chip" data-new="" title="New tag, created when you save">
            {name}
            <button type="button" aria-label={`Remove ${name}`} onClick={() => onChange(ids, added.filter((x) => x !== name))}>
              ×
            </button>
          </span>
        ))}
      </div>
      <input
        type="text"
        list="cms-tag-list"
        value={text}
        placeholder="Type a tag and press Enter"
        onChange={(e) => {
          const v = e.target.value;
          // Picking from the list fills the whole name: add it right away.
          if (all.some((t) => t.name === v)) add(v);
          else setText(v);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            add(text);
          }
        }}
      />
      <datalist id="cms-tag-list">
        {all.filter((t) => !ids.includes(t.id)).map((t) => (
          <option key={t.id} value={t.name} />
        ))}
      </datalist>
      <span className="cms-hint">Yellow tags are new and are created when you save.</span>
    </div>
  );
}

function FeaturedImage({ item, onChange }: { item: MediaItem | null; onChange: (m: MediaItem | null) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="cms-featured cms-grid" style={{ gap: "0.5rem" }}>
      {item ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element -- CMS thumbnail */}
          <img src={item.url} alt={item.alt} />
          <span className="cms-hint">{item.alt ? `Alt text: ${item.alt}` : "No alt text. Add it in Media."}</span>
        </>
      ) : (
        <p className="cms-hint">No featured image. It is used at the top of the article, on story cards and when the story is shared.</p>
      )}
      <div className="cms-actions">
        <button type="button" className="cms-btn cms-btn-sm" onClick={() => setOpen(true)}>
          {item ? "Change image" : "Choose image"}
        </button>
        {item && (
          <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
      <MediaPicker
        open={open}
        title="Choose the featured image"
        onClose={() => setOpen(false)}
        onPick={(m) => {
          onChange(m);
          setOpen(false);
        }}
      />
    </div>
  );
}

export function ArticleSearch({ onPick, excludeIds, placeholder }: { onPick: (o: ArticleOption) => void; excludeIds: number[]; placeholder?: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<ArticleOption[]>([]);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const t = setTimeout(async () => setResults(await searchArticlesAction(q)), 200);
    return () => clearTimeout(t);
  }, [q, open]);
  const shown = results.filter((r) => !excludeIds.includes(r.id));
  return (
    <div className="cms-picker" onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setOpen(false)}>
      <input type="search" value={q} placeholder={placeholder ?? "Search articles by title or URL"} onFocus={() => setOpen(true)} onChange={(e) => setQ(e.target.value)} aria-label="Search articles" />
      {open && shown.length > 0 && (
        <div className="cms-picker-list">
          {shown.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => {
                onPick(r);
                setQ("");
                setOpen(false);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- CMS thumbnail */}
              {r.image ? <img src={r.image} alt="" /> : <span className="cms-pick-thumb" />}
              <span>
                {r.title}
                <br />
                <small className="cms-hint">
                  /{r.slug}/ {r.state !== "published" && <StateBadge state={r.state} />}
                </small>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function PickedArticle({ o, onRemove, onUp, onDown }: { o: ArticleOption; onRemove: () => void; onUp?: () => void; onDown?: () => void }) {
  return (
    <div className="cms-picked">
      {/* eslint-disable-next-line @next/next/no-img-element -- CMS thumbnail */}
      {o.image ? <img className="cms-pick-thumb" src={o.image} alt="" /> : <span className="cms-pick-thumb" />}
      <div>
        <strong>{o.title}</strong>
        <small>/{o.slug}/</small>
      </div>
      {o.state !== "published" && <StateBadge state={o.state} />}
      {onUp && (
        <button type="button" className="cms-btn cms-btn-sm" onClick={onUp} aria-label="Move up">
          ↑
        </button>
      )}
      {onDown && (
        <button type="button" className="cms-btn cms-btn-sm" onClick={onDown} aria-label="Move down">
          ↓
        </button>
      )}
      <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={onRemove}>
        Remove
      </button>
    </div>
  );
}

function move<T>(list: T[], i: number, d: number): T[] {
  const out = [...list];
  const j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

function RelatedPicker({ ids, options, excludeId, onChange }: { ids: number[] | null; options: ArticleOption[]; excludeId: number | null; onChange: (ids: number[] | null, opts: ArticleOption[]) => void }) {
  const auto = ids === null;
  const picked = (ids ?? []).map((id) => options.find((o) => o.id === id)).filter((o): o is ArticleOption => !!o);
  return (
    <section className="cms-panel cms-grid" style={{ maxWidth: "48rem" }}>
      <h2>Related stories</h2>
      <p className="cms-hint">The article page shows three related stories in its sidebar.</p>
      <label className="cms-check">
        <input type="radio" name="related-mode" checked={auto} onChange={() => onChange(null, options)} />
        <span>
          <strong>Automatic</strong>: the newest stories from the same category.
        </span>
      </label>
      <label className="cms-check">
        <input type="radio" name="related-mode" checked={!auto} onChange={() => onChange(picked.map((p) => p.id), options)} />
        <span>
          <strong>Choose</strong> up to {MAX_RELATED} stories. Empty places are filled automatically.
        </span>
      </label>
      {!auto && (
        <div className="cms-grid" style={{ gap: "0.5rem" }}>
          {picked.map((o, i) => (
            <PickedArticle
              key={o.id}
              o={o}
              onRemove={() => onChange(ids!.filter((x) => x !== o.id), options)}
              onUp={i > 0 ? () => onChange(move(ids!, i, -1), options) : undefined}
              onDown={i < picked.length - 1 ? () => onChange(move(ids!, i, 1), options) : undefined}
            />
          ))}
          {picked.length < MAX_RELATED && (
            <ArticleSearch excludeIds={[...(ids ?? []), ...(excludeId ? [excludeId] : [])]} onPick={(o) => onChange([...(ids ?? []), o.id], [...options, o])} />
          )}
        </div>
      )}
    </section>
  );
}

function History({ kind, id, timeZone, onLoad }: { kind: "article" | "page"; id: number | null; timeZone: string; onLoad: (revId: number, when: string) => void }) {
  const [items, setItems] = useState<RevisionItem[] | null>(null);
  useEffect(() => {
    if (id) revisionsAction(kind, id).then(setItems);
  }, [kind, id]);
  if (!id) return <p className="cms-hint">History starts after the first save.</p>;
  if (!items) return <p className="cms-hint">Loading…</p>;
  return (
    <section className="cms-panel" style={{ maxWidth: "48rem" }}>
      <h2>Saved versions</h2>
      {items.length === 0 && <p className="cms-hint">No versions yet.</p>}
      <table className="cms-table">
        <tbody>
          {items.map((r) => {
            const when = stamp(r.createdAt, timeZone);
            return (
              <tr key={r.id}>
                <td>{when}</td>
                <td>{r.note ?? r.source}</td>
                <td className="cms-row-actions">
                  {r.restorable ? (
                    <button type="button" className="cms-btn cms-btn-sm" onClick={() => onLoad(r.id, when)}>
                      Load into editor
                    </button>
                  ) : (
                    <span className="cms-hint">{r.source === "import" ? "WordPress import" : "—"}</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}

export type { PublicState };
