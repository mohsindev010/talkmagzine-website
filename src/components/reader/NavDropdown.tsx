"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { NavLink } from "@/lib/content/settings";

/**
 * A main-menu dropdown. Opens on hover (pointer devices) or click, and closes when the
 * pointer leaves, on an outside click, on Escape, or after a link is followed, so it never
 * stays stuck open the way a <details> element does.
 */
export function NavDropdown({ label, links }: { label: string; links: NavLink[] }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const pathname = usePathname();

  useEffect(() => setOpen(false), [pathname]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        root.current?.querySelector("button")?.focus();
      }
    };
    document.addEventListener("pointerdown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  // With a mouse, hovering opens the menu, so a click on the label should not close it again.
  const mouse = useRef(false);
  const hover = (next: boolean) => (e: React.PointerEvent) => {
    mouse.current = e.pointerType === "mouse";
    if (mouse.current) setOpen(next);
  };

  return (
    <div
      ref={root}
      className="nav-details"
      data-open={open || undefined}
      onPointerEnter={hover(true)}
      onPointerLeave={hover(false)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      <button type="button" className="nav-summary" aria-expanded={open} onClick={() => setOpen((o) => (mouse.current ? true : !o))}>
        {label}
      </button>
      <div hidden={!open}>
        {links.map((l, j) => (
          <Link key={l.href + j} href={l.href} onClick={() => setOpen(false)}>
            {l.label}
          </Link>
        ))}
      </div>
    </div>
  );
}
