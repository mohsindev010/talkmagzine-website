"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { removeSaved, storageAvailable, useReadingList } from "@/lib/reader/reading-list";

/** Header button with saved-count badge, plus the reading-list drawer. */
export function ReadingList() {
  const list = useReadingList();
  const dialog = useRef<HTMLDialogElement>(null);
  const [blocked, setBlocked] = useState(false);

  return (
    <>
      <button
        className="icon-button reading-button"
        type="button"
        aria-label={`Reading list${list.length ? `, ${list.length} saved` : ""}`}
        aria-haspopup="dialog"
        onClick={() => {
          setBlocked(!storageAvailable()); // checked on open: private modes can block storage
          dialog.current?.showModal();
        }}
      >
        <span className="icon icon-bookmark" aria-hidden="true" />
        {list.length > 0 && (
          <span className="saved-count" aria-hidden="true">
            {list.length}
          </span>
        )}
      </button>

      <dialog
        ref={dialog}
        className="panel panel-saved"
        aria-labelledby="saved-title"
        onClick={(e) => e.target === dialog.current && dialog.current?.close()}
      >
        <div className="panel-content">
          <div className="panel-header">
            <h2 id="saved-title">Reading list</h2>
            <button type="button" className="icon-button" aria-label="Close reading list" onClick={() => dialog.current?.close()}>
              <span className="icon icon-close" aria-hidden="true" />
            </button>
          </div>
          {blocked ? (
            <p className="empty-state">Your browser is blocking storage, so stories can’t be saved on this device.</p>
          ) : list.length === 0 ? (
            <p className="empty-state">Save a story with its bookmark button and it will be here when you come back.</p>
          ) : (
            <>
              <p className="panel-status">Saved in this browser on this device.</p>
              <ul className="results">
                {list.map((s) => (
                  <li key={s.id} className="result">
                    <Link href={`/${s.slug}/`} onClick={() => dialog.current?.close()}>
                      {s.image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={s.image} alt="" loading="lazy" decoding="async" />
                      ) : (
                        <span className="result-placeholder" aria-hidden="true" />
                      )}
                      <span>
                        {s.category && <small>{s.category}</small>}
                        {s.title}
                      </span>
                    </Link>
                    <button
                      type="button"
                      className="icon-button save-button"
                      aria-pressed="true"
                      aria-label={`Remove saved story: ${s.title}`}
                      onClick={() => removeSaved(s.id)}
                    >
                      <span className="icon icon-bookmark" aria-hidden="true" />
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </dialog>
    </>
  );
}
