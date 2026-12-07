"use client";
import { useEffect, useState } from "react";

/** Opens the main navigation on narrow screens. Escape closes it and returns focus. */
export function MenuButton({ controls }: { controls: string }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    document.getElementById(controls)?.classList.toggle("nav-open", open);
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        document.querySelector<HTMLButtonElement>(".menu-button")?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, controls]);

  return (
    <button
      className="icon-button menu-button"
      type="button"
      aria-label={open ? "Close menu" : "Open menu"}
      aria-expanded={open}
      aria-controls={controls}
      onClick={() => setOpen((o) => !o)}
    >
      <span className={`icon ${open ? "icon-close" : "icon-menu"}`} aria-hidden="true" />
    </button>
  );
}
