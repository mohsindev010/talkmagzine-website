import { CategoryView, categoryMetadata } from "@/components/editorial/CategoryView";

// Reads the CMS on every request so newly published stories show immediately.
export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  return categoryMetadata(slug, 1);
}

export default async function CategoryPage({ params }: PageProps<"/category/[slug]">) {
  const { slug } = await params;
  return <CategoryView slug={slug} page={1} />;
}
