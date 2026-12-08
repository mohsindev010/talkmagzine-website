"use client";

import { useState } from "react";
import { MediaPicker } from "./MediaPicker";

/** An image chosen from the media library, submitted as a hidden id field. */
export function ImageField({ name, initial, label }: { name: string; initial: { id: number; url: string | null } | null; label: string }) {
  const [item, setItem] = useState(initial);
  const [open, setOpen] = useState(false);
  return (
    <div className="cms-field">
      <span>{label}</span>
      <input type="hidden" name={name} value={item?.id ?? ""} />
      <div className="cms-actions">
        {/* eslint-disable-next-line @next/next/no-img-element -- CMS thumbnail */}
        {item?.url ? <img src={item.url} alt="" width={72} height={72} style={{ objectFit: "cover", borderRadius: "50%" }} /> : <span className="cms-hint">None</span>}
        <button type="button" className="cms-btn cms-btn-sm" onClick={() => setOpen(true)}>
          {item ? "Change" : "Choose image"}
        </button>
        {item && (
          <button type="button" className="cms-btn cms-btn-sm cms-btn-danger" onClick={() => setItem(null)}>
            Remove
          </button>
        )}
      </div>
      <MediaPicker
        open={open}
        title={label}
        onClose={() => setOpen(false)}
        onPick={(m) => {
          setItem({ id: m.id, url: m.url });
          setOpen(false);
        }}
      />
    </div>
  );
}
