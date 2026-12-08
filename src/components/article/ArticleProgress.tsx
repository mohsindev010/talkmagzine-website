"use client";
import { useEffect, useRef } from "react";

/**
 * The reading-progress bar plus the "In this article" highlight, as in the approved
 * design: progress follows the article body, and the outline marks the last section
 * heading that has scrolled past the top of the window. Choosing a section in the
 * mobile outline closes it.
 */
export function ArticleProgress({ sectionIds }: { sectionIds: string[] }) {
  const bar = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const body = document.querySelector<HTMLElement>(".post-body");
    const headings = sectionIds.map((id) => document.getElementById(id)).filter((h): h is HTMLElement => !!h);
    const links = Array.from(document.querySelectorAll<HTMLAnchorElement>(".post-outline-list a"));
    let frame = 0;
    let current = "";

    function update() {
      frame = 0;
      if (body && bar.current) {
        const r = body.getBoundingClientRect();
        const progress = Math.max(0, Math.min(1, (96 - r.top) / Math.max(1, r.height - 0.74 * window.innerHeight + 96)));
        bar.current.style.transform = `scaleX(${progress})`;
      }
      const active = headings.findLast((h) => h.getBoundingClientRect().top <= 140)?.id ?? "";
      if (active !== current) {
        current = active;
        for (const a of links) {
          if (a.hash === `#${active}`) a.setAttribute("aria-current", "location");
          else a.removeAttribute("aria-current");
        }
      }
    }
    const schedule = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    const mobile = document.querySelector<HTMLDetailsElement>(".post-outline-mobile");
    const closeMobile = (e: Event) => {
      if (mobile && (e.target as Element).closest("a")) mobile.open = false;
    };

    schedule();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    mobile?.addEventListener("click", closeMobile);
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mobile?.removeEventListener("click", closeMobile);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [sectionIds]);

  return <div className="post-progress" ref={bar} aria-hidden="true" style={{ transform: "scaleX(0)" }} />;
}
