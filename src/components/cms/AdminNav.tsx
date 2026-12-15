"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CmsIcon, type IconName } from "./icons";

const GROUPS: { label: string; links: { href: string; label: string; icon: IconName; exact?: boolean }[] }[] = [
  { label: "", links: [{ href: "/admin/", label: "Overview", icon: "home", exact: true }] },
  {
    label: "Content",
    links: [
      { href: "/admin/articles/", label: "Articles", icon: "article" },
      { href: "/admin/pages/", label: "Pages", icon: "page" },
      { href: "/admin/media/", label: "Media", icon: "image" },
    ],
  },
  {
    label: "Organise",
    links: [
      { href: "/admin/categories/", label: "Categories", icon: "tag" },
      { href: "/admin/authors/", label: "Authors", icon: "user" },
    ],
  },
  {
    label: "Site",
    links: [
      { href: "/admin/homepage/", label: "Homepage", icon: "layout" },
      { href: "/admin/navigation/", label: "Header & footer", icon: "menu" },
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
                <CmsIcon name={l.icon} />
                {l.label}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
