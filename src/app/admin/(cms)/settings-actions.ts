"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/cms/auth";
import {
  chromeDraftSchema,
  deleteSettings,
  getHomepageSettings,
  getSiteSettings,
  homepageSchema,
  navigationSchema,
  siteSchema,
  writeSettings,
  type ChromeDraft,
} from "@/lib/content/settings";

type Result = { ok: boolean; message: string };

const HREF = /^(\/|https?:\/\/|mailto:|tel:|#)/i;

/** Every menu address must be a site path, a full https link, mailto: or tel:. */
function badLink(d: ChromeDraft): string | null {
  const links = [
    ...d.navigation.utilityLeft,
    ...d.navigation.utilityRight,
    ...d.navigation.primary.flatMap((p) => [...(p.children.length ? [] : [{ label: p.label, href: p.href }]), ...p.children]),
    ...d.navigation.footerColumns.flatMap((c) => c.links),
    ...d.site.social.map((x) => ({ label: x.label, href: x.url })),
  ];
  const bad = links.find((l) => !l.label.trim() || !HREF.test(l.href.trim()));
  if (!bad) return null;
  return !bad.label.trim() ? "Every link needs a label." : `“${bad.label}”: the address must start with / or https://`;
}

const filled = (l: { label: string; href: string }) => !!(l.label.trim() || l.href.trim());

/** Drops rows left completely empty, trims everything else. */
function clean(d: ChromeDraft): ChromeDraft {
  const links = (ls: { label: string; href: string }[]) => ls.filter(filled).map((l) => ({ label: l.label.trim(), href: l.href.trim() }));
  return {
    navigation: {
      utilityLeft: links(d.navigation.utilityLeft),
      utilityRight: links(d.navigation.utilityRight),
      primary: d.navigation.primary
        .map((p) => ({ label: p.label.trim(), href: p.href.trim(), children: links(p.children) }))
        .filter((p) => p.label || p.href || p.children.length),
      footerColumns: d.navigation.footerColumns.map((c) => ({ title: c.title.trim(), links: links(c.links) })).filter((c) => c.title || c.links.length),
    },
    site: {
      ...d.site,
      tagline: d.site.tagline.trim(),
      contactEmail: d.site.contactEmail?.trim() || null,
      postalAddress: d.site.postalAddress?.trim() || null,
      social: d.site.social.filter((x) => x.label.trim() || x.url.trim()).map((x) => ({ label: x.label.trim(), url: x.url.trim() })),
    },
  };
}

/** Turns a schema path such as "navigation › primary › 2 › label" into words. */
function friendly(err: string): string {
  if (/contactEmail/.test(err)) return "The contact email is not a valid email address.";
  if (/social .* url/.test(err)) return "Each social link needs a full address starting with https://";
  if (/label|title/.test(err)) return "Every link and column needs a label.";
  return err;
}

export async function saveNavDraftAction(draft: ChromeDraft): Promise<Result> {
  await requireAdmin();
  const r = await writeSettings("navigation:draft", chromeDraftSchema, clean(draft));
  return r.ok ? { ok: true, message: "Draft saved. The public site is unchanged until you publish navigation." } : { ok: false, message: friendly(r.error) };
}

export async function publishNavAction(draft: ChromeDraft): Promise<Result> {
  await requireAdmin();
  const d = clean(draft);
  const parsed = chromeDraftSchema.safeParse(d);
  if (!parsed.success) {
    const i = parsed.error.issues[0];
    return { ok: false, message: friendly(`${i.path.join(" › ")}: ${i.message}`) };
  }
  const bad = badLink(parsed.data);
  if (bad) return { ok: false, message: bad };
  const nav = await writeSettings("navigation", navigationSchema, parsed.data.navigation);
  if (!nav.ok) return { ok: false, message: nav.error };
  const site = await writeSettings("site", siteSchema, { ...(await getSiteSettings()), ...parsed.data.site });
  if (!site.ok) return { ok: false, message: site.error };
  await deleteSettings("navigation:draft");
  revalidatePath("/", "layout");
  return { ok: true, message: "Navigation published. The header and footer show it now." };
}

export async function discardNavDraftAction(): Promise<void> {
  await requireAdmin();
  await deleteSettings("navigation:draft");
  revalidatePath("/admin/navigation/");
}

export async function saveHomepageAction(input: { editorsPickIds: number[]; spotlightId: number | null; spotlightLabel: string }): Promise<Result> {
  await requireAdmin();
  const current = await getHomepageSettings();
  const r = await writeSettings("homepage", homepageSchema, {
    ...current,
    editorsPickIds: input.editorsPickIds.slice(0, 4),
    spotlightId: input.spotlightId,
    spotlightLabel: input.spotlightLabel.trim() || "Spotlight",
  });
  revalidatePath("/");
  return r.ok ? { ok: true, message: "Homepage saved. It shows on the public site now." } : { ok: false, message: r.error };
}
