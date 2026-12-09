"use client";

import { useEffect, useRef, useState } from "react";
import type { Celebrity } from "@/lib/tools/celebrity";

type State = { status: "idle" | "loading" | "error"; message?: string; matches: Celebrity[] };

const ERRORS: Record<string, string> = {
  "not-configured": "The live celebrity lookup isn’t available right now. Enter a date of birth instead.",
  unavailable: "The celebrity database didn’t respond. Please try again in a moment.",
  "invalid-name": "Type at least two letters of a name.",
  "too-many": "Too many lookups in a short time. Please wait a minute and try again.",
};

async function fetchCelebrity(name: string, signal?: AbortSignal): Promise<{ ok: true; people: Celebrity[] } | { ok: false; error: string }> {
  const res = await fetch(`/api/celebrity/?name=${encodeURIComponent(name)}`, { signal });
  return (await res.json()) as { ok: true; people: Celebrity[] } | { ok: false; error: string };
}

/**
 * "Quick-Select a Celebrity": looks a name up in the API Ninjas database through
 * our own /api/celebrity/ route and hands the chosen person to the tool.
 * A ?name= in the page address (from a search-page profile card) is looked up on load.
 */
export function CelebritySearch({ id, buttonLabel, onPick }: { id: string; buttonLabel: string; onPick: (c: Celebrity) => void }) {
  const [name, setName] = useState("");
  const [state, setState] = useState<State>({ status: "idle", matches: [] });
  const onPickRef = useRef(onPick);
  const ctrlRef = useRef<AbortController | null>(null);
  useEffect(() => {
    onPickRef.current = onPick;
  }, [onPick]);

  const lookup = async (raw: string) => {
    const q = raw.trim();
    if (q.length < 2) {
      setState({ status: "error", message: ERRORS["invalid-name"], matches: [] });
      return;
    }
    ctrlRef.current?.abort();
    const ctrl = new AbortController();
    ctrlRef.current = ctrl;
    setState({ status: "loading", matches: [] });
    try {
      const r = await fetchCelebrity(q, ctrl.signal);
      if (!r.ok) return setState({ status: "error", message: ERRORS[r.error] ?? ERRORS.unavailable, matches: [] });
      if (!r.people.length) return setState({ status: "error", message: `No celebrity named “${q}” was found. Check the spelling or enter a date of birth instead.`, matches: [] });
      const exact = r.people.find((p) => p.name.toLowerCase() === q.toLowerCase());
      if (exact || r.people.length === 1) {
        setState({ status: "idle", matches: [] });
        onPickRef.current(exact ?? r.people[0]);
      } else setState({ status: "idle", matches: r.people });
    } catch (err) {
      if ((err as Error).name !== "AbortError") setState({ status: "error", message: ERRORS.unavailable, matches: [] });
    }
  };

  // Look up ?name= once on load.
  const lookupRef = useRef(lookup);
  useEffect(() => {
    lookupRef.current = lookup;
  });
  useEffect(() => {
    const initial = new URLSearchParams(window.location.search).get("name")?.trim();
    if (initial) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- one-off sync from the address bar on load
      setName(initial);
      void lookupRef.current(initial);
    }
  }, []);

  return (
    <div className="ct-search">
      <label className="ct-label" htmlFor={id}>
        Quick-Select a Celebrity
      </label>
      {/* method=get + name="name": a submit before the page's script has loaded still works, because
          it reloads with ?name=…, which is looked up on load (audit 2026-12-09: early submits showed nothing). */}
      <form
        className="ct-search-row"
        method="get"
        onSubmit={(e) => {
          e.preventDefault();
          void lookup(name);
        }}
      >
        <input
          id={id}
          name="name"
          type="search"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Type a name e.g. Taylor Swift…"
          autoComplete="off"
          maxLength={60}
          aria-describedby={`${id}-hint`}
        />
        <button className="button button-dark" type="submit" disabled={state.status === "loading"}>
          {state.status === "loading" ? "Looking up…" : buttonLabel}
        </button>
      </form>
      <p className="ct-hint" id={`${id}-hint`}>
        Search live from the API Ninjas celebrity database.
      </p>
      <div aria-live="polite">
        {state.status === "error" && <p className="ct-error">{state.message}</p>}
        {state.matches.length > 0 && (
          <div className="ct-matches">
            <p>Which one do you mean?</p>
            <ul>
              {state.matches.map((m) => (
                <li key={`${m.name}-${m.birthday}`}>
                  <button
                    type="button"
                    onClick={() => {
                      setState({ status: "idle", matches: [] });
                      setName(m.name);
                      onPick(m);
                    }}
                  >
                    <strong>{m.name}</strong>
                    <span>{[m.occupations[0], m.birthday?.slice(0, 4)].filter(Boolean).join(" · ")}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

/** Copy and Share buttons under a result, as on the original tools. */
export function ResultActions({ text, title }: { text: string; title: string }) {
  const [copied, setCopied] = useState<"" | "ok" | "fail">("");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      setCopied("fail");
    }
    window.setTimeout(() => setCopied(""), 2500);
  };
  return (
    <div className="ct-actions">
      <button type="button" className="button button-outline" onClick={copy}>
        📋 Copy Result
      </button>
      <button
        type="button"
        className="button button-outline"
        onClick={async () => {
          if (navigator.share) {
            try {
              await navigator.share({ title, text, url: window.location.href.split("?")[0] });
            } catch {
              /* cancelled */
            }
          } else void copy();
        }}
      >
        ↗ Share
      </button>
      <span className="ct-copied" aria-live="polite">
        {copied === "ok" ? "✓ Copied to clipboard!" : copied === "fail" ? "Could not copy — please copy the result manually." : ""}
      </span>
    </div>
  );
}
