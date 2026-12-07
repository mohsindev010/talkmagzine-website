"use client";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

export type QuickResult = { id: number; slug: string; title: string; category: string | null; image: string | null };

/**
 * Quick search. Uses the same search service as the /search/ page (roadmap §11);
 * pressing Enter goes to the full results page. "/" opens it from anywhere.
 */
export function SearchDialog({ latest }: { latest: QuickResult[] }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [state, setState] = useState<{ status: "idle" | "loading" | "done" | "error"; results: QuickResult[]; total: number }>({
    status: "idle",
    results: [],
    total: 0,
  });

  const open = () => {
    dialog.current?.showModal();
    input.current?.focus();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      const typing = target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
      if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return; // short queries show the latest stories; see `idle` below
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setState((s) => ({ ...s, status: "loading" }));
      try {
        const res = await fetch(`/api/search/?q=${encodeURIComponent(q)}&limit=6`, { signal: ctrl.signal });
        if (!res.ok) throw new Error(String(res.status));
        const data = (await res.json()) as { total: number; results: QuickResult[] };
        setState({ status: "done", results: data.results, total: data.total });
      } catch (err) {
        if ((err as Error).name !== "AbortError") setState({ status: "error", results: [], total: 0 });
      }
    }, 220);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query]);

  const idle = query.trim().length < 2 || state.status === "idle";
  const showing = idle ? latest : state.results;
  const status = idle
      ? "Latest stories"
      : state.status === "loading"
        ? "Searching…"
        : state.status === "error"
          ? "Search isn’t available right now. Press Enter to try the full results page."
          : state.total === 0
            ? `No stories match “${query.trim()}”. Try fewer or different words.`
            : `${state.total} ${state.total === 1 ? "story" : "stories"} found${state.total > state.results.length ? ". Press Enter to see them all." : ""}`;

  return (
    <>
      <button className="action-search" type="button" aria-label="Search stories" aria-haspopup="dialog" onClick={open}>
        <span className="icon icon-search" aria-hidden="true" />
        <span>Search</span>
        <kbd aria-label="Slash shortcut">/</kbd>
      </button>

      <dialog
        ref={dialog}
        className="panel panel-search"
        aria-labelledby="search-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <div className="panel-content">
          <div className="panel-header">
            <h2 id="search-title">Search stories</h2>
            <button type="button" className="icon-button" aria-label="Close search stories" onClick={() => dialog.current?.close()}>
              <span className="icon icon-close" aria-hidden="true" />
            </button>
          </div>
          <form className="search-form" role="search" action="/search/">
            <label className="visually-hidden" htmlFor="search-query">
              Search by story or topic
            </label>
            <input
              ref={input}
              id="search-query"
              type="search"
              name="q"
              autoComplete="off"
              placeholder="Search by story or topic"
              required
              maxLength={200}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <button className="button button-dark" type="submit">
              Search site
            </button>
          </form>
          <p className="panel-status" aria-live="polite">
            {status}
          </p>
          <ul className="results">
            {showing.map((r) => (
              <li key={r.id} className="result">
                <Link href={`/${r.slug}/`} onClick={() => dialog.current?.close()}>
                  {r.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.image} loading="lazy" decoding="async" alt="" />
                  ) : (
                    <span className="result-placeholder" aria-hidden="true" />
                  )}
                  <span>
                    {r.category && <small>{r.category}</small>}
                    {r.title}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      </dialog>
    </>
  );
}
