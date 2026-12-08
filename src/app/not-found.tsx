import { NotFoundContent } from "@/components/editorial/NotFoundContent";
import { SiteChrome } from "@/components/editorial/SiteChrome";

/**
 * 404 for addresses that match no route at all. These render under the root layout only,
 * so the page brings the site's header and footer itself. Pages inside (site) that call
 * notFound() use (site)/not-found.tsx instead, which is already inside the site frame.
 */
export default function NotFound() {
  return (
    <SiteChrome>
      <NotFoundContent />
    </SiteChrome>
  );
}
