"use client";

import { useState, useTransition } from "react";
import type { ArticleOption } from "@/lib/cms/content";
import { ArticleSearch, PickedArticle } from "@/components/cms/ContentEditor";
import { Toast, type ToastMsg } from "@/components/cms/ui";
import { saveHomepageAction } from "../settings-actions";

const MAX_PICKS = 4;

function move<T>(list: T[], i: number, d: number): T[] {
  const out = [...list];
  const j = i + d;
  if (j < 0 || j >= out.length) return out;
  [out[i], out[j]] = [out[j], out[i]];
  return out;
}

export function HomepageEditor({ picks: initialPicks, spotlight: initialSpot, spotlightLabel }: { picks: ArticleOption[]; spotlight: ArticleOption | null; spotlightLabel: string }) {
  const [picks, setPicks] = useState(initialPicks);
  const [spot, setSpot] = useState(initialSpot);
  const [label, setLabel] = useState(spotlightLabel);
  const [msg, setMsg] = useState<ToastMsg | null>(null);
  const [pending, start] = useTransition();
  const unpublished = [...picks, ...(spot ? [spot] : [])].filter((p) => p.state === "draft");

  return (
    <div className="cms-grid" style={{ maxWidth: "56rem" }}>
      <section className="cms-panel cms-grid">
        <h2>Editor&apos;s Picks</h2>
        <p className="cms-hint">The rotating cover at the top of the homepage. Choose up to {MAX_PICKS}. With none chosen, the four newest stories are used.</p>
        {picks.map((o, i) => (
          <PickedArticle
            key={o.id}
            o={o}
            onRemove={() => setPicks(picks.filter((p) => p.id !== o.id))}
            onUp={i > 0 ? () => setPicks(move(picks, i, -1)) : undefined}
            onDown={i < picks.length - 1 ? () => setPicks(move(picks, i, 1)) : undefined}
          />
        ))}
        {picks.length < MAX_PICKS && <ArticleSearch excludeIds={picks.map((p) => p.id)} onPick={(o) => setPicks([...picks, o])} placeholder="Add a story: search by title or URL" />}
      </section>

      <section className="cms-panel cms-grid">
        <h2>Spotlight</h2>
        <p className="cms-hint">The large story beside Latest Articles. With none chosen, the newest Celebrity Bios story is used, labelled “Star Spotlight”.</p>
        {spot ? <PickedArticle o={spot} onRemove={() => setSpot(null)} /> : <ArticleSearch excludeIds={[]} onPick={setSpot} placeholder="Choose a story: search by title or URL" />}
        {spot && (
          <label className="cms-field">
            <span>Label</span>
            <input type="text" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Spotlight" />
          </label>
        )}
      </section>

      {unpublished.length > 0 && (
        <p className="cms-notice" data-tone="warn">
          Not published yet: {unpublished.map((u) => `“${u.title}”`).join(", ")}. Unpublished stories are skipped on the homepage until they go live.
        </p>
      )}

      <div className="cms-actions">
        <button
          type="button"
          className="cms-btn cms-btn-accent"
          disabled={pending}
          onClick={() =>
            start(async () => {
              const r = await saveHomepageAction({ editorsPickIds: picks.map((p) => p.id), spotlightId: spot?.id ?? null, spotlightLabel: label });
              setMsg({ tone: r.ok ? "ok" : "error", text: r.message });
            })
          }
        >
          {pending ? "Saving…" : "Save & publish homepage"}
        </button>
        <a className="cms-btn" href="/" target="_blank" rel="noopener">
          View homepage ↗
        </a>
      </div>
      <Toast msg={msg} onDone={() => setMsg(null)} />
    </div>
  );
}
