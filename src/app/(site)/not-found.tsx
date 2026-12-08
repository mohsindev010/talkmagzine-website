import { NotFoundContent } from "@/components/editorial/NotFoundContent";

/** 404 for site pages that call notFound(): rendered inside (site)/layout, which supplies the frame. */
export default function SiteNotFound() {
  return <NotFoundContent />;
}
