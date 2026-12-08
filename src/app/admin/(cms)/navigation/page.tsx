import type { Metadata } from "next";
import { requireAdmin } from "@/lib/cms/auth";
import { getChromeDraft, getNavigationSettings, getSiteSettings } from "@/lib/content/settings";
import { NavEditor } from "./NavEditor";

export const metadata: Metadata = { title: "Header & footer" };

export default async function NavigationPage() {
  await requireAdmin();
  const [draft, nav, site] = await Promise.all([getChromeDraft(), getNavigationSettings(), getSiteSettings()]);
  const live = { navigation: nav, site: { tagline: site.tagline, contactEmail: site.contactEmail, postalAddress: site.postalAddress, social: site.social } };
  return (
    <>
      <div className="cms-head">
        <h1>Header &amp; footer</h1>
        <p>Menus, contact details and social links shown on every page. Save a draft to keep working privately, then publish navigation.</p>
      </div>
      <NavEditor initial={draft ?? live} hasDraft={!!draft} />
    </>
  );
}
