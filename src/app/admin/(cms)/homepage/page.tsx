import type { Metadata } from "next";
import { requireAdmin } from "@/lib/cms/auth";
import { articleOptionsByIds } from "@/lib/cms/content";
import { getHomepageSettings } from "@/lib/content/settings";
import { HomepageEditor } from "./HomepageEditor";

export const metadata: Metadata = { title: "Homepage" };

export default async function HomepageSettingsPage() {
  await requireAdmin();
  const home = await getHomepageSettings();
  const picks = home.editorsPickIds.length ? home.editorsPickIds : home.featuredIds;
  const [options, spotlight] = await Promise.all([articleOptionsByIds(picks), articleOptionsByIds(home.spotlightId ? [home.spotlightId] : [])]);
  return (
    <>
      <div className="cms-head">
        <h1>Homepage</h1>
        <p>Choose the stories at the top of the homepage. Everything else on the homepage fills itself from the newest published stories.</p>
      </div>
      <HomepageEditor picks={options} spotlight={spotlight[0] ?? null} spotlightLabel={home.spotlightId ? home.spotlightLabel : ""} />
    </>
  );
}
