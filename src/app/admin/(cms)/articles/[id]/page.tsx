import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/cms/auth";
import { loadArticleEditor } from "@/lib/cms/content";
import { ContentEditor } from "@/components/cms/ContentEditor";
import { editorProps } from "../../editor-props";

export const metadata: Metadata = { title: "Edit article" };

export default async function EditArticle({ params }: PageProps<"/admin/articles/[id]">) {
  await requireAdmin();
  const id = Number((await params).id);
  const data = Number.isInteger(id) ? await loadArticleEditor(id) : null;
  if (!data) notFound();
  return <ContentEditor key={id} {...await editorProps(data)} />;
}
