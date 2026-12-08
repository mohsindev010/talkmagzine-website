import { notFound, permanentRedirect } from "next/navigation";
import { CategoryView, categoryHref, categoryMetadata, parsePage } from "@/components/editorial/CategoryView";

// Same address pattern as WordPress (/category/{slug}/page/{n}/), so old links keep working.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/category/[slug]/page/[n]">) {
  const { slug, n } = await params;
  const page = parsePage(n);
  return page ? categoryMetadata(slug, page) : {};
}

export default async function CategoryPageN({ params }: PageProps<"/category/[slug]/page/[n]">) {
  const { slug, n } = await params;
  const page = parsePage(n);
  if (!page) notFound();
  if (page === 1) permanentRedirect(categoryHref(slug.toLowerCase(), 1));
  return <CategoryView slug={slug} page={page} />;
}
