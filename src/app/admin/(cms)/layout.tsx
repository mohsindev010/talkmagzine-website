import type { Metadata } from "next";
import { requireAdmin } from "@/lib/cms/auth";
import { AdminNav } from "@/components/cms/AdminNav";
import { CmsIcon } from "@/components/cms/icons";
import { logout } from "../login/actions";
import "../admin.css";

export const metadata: Metadata = {
  title: { default: "TalkTrend CMS", template: "%s · TalkTrend CMS" },
  robots: { index: false, follow: false },
};

export default async function CmsLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return (
    <div className="cms">
      <aside className="cms-side">
        <div className="cms-brand" aria-label="TalkTrend CMS">
          <span>TALK</span>
          <span>TREND</span>
          <small>CMS</small>
        </div>
        <AdminNav />
        <div className="cms-side-foot">
          <a href="/" target="_blank" rel="noopener">
            <CmsIcon name="external" size={16} />
            View site
          </a>
          <form action={logout}>
            <button type="submit">
              <CmsIcon name="logout" size={16} />
              Sign out
            </button>
          </form>
        </div>
      </aside>
      <div className="cms-main">{children}</div>
    </div>
  );
}
