"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const GROUPS: { label: string; links: { href: string; label: string; exact?: boolean }[] }[] = [
  { label: "", links: [{ href: "/admin/", label: "Overview", exact: true }] },
  {
    label: "Content",
    links: [
      { href: "/admin/articles/", label: "Articles" },
      { href: "/admin/pages/", label: "Pages" },
      { href: "/admin/media/", label: "Media" },
    ],
  },
  {
    label: "Organise",
    links: [
      { href: "/admin/categories/", label: "Categories" },
      { href: "/admin/authors/", label: "Authors" },
    ],
  },
  {
    label: "Site",
    links: [
      { href: "/admin/homepage/", label: "Homepage" },
      { href: "/admin/navigation/", label: "Header & footer" },
    ],
  },
];

export function AdminNav() {
  const path = usePathname() ?? "";
  const norm = path.endsWith("/") ? path : `${path}/`;
  return (
    <nav className="cms-nav" aria-label="CMS">
      {GROUPS.map((g) => (
        <div key={g.label || "top"} className="cms-nav-group">
          {g.label && <div className="cms-nav-label">{g.label}</div>}
          {g.links.map((l) => {
            const active = l.exact ? norm === l.href : norm.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={active ? "page" : undefined}>
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
