import type { Metadata } from "next";
import { requireAdmin } from "@/lib/cms/auth";
import { ContentEditor } from "@/components/cms/ContentEditor";
import { editorProps, newEditorData } from "../../editor-props";

export const metadata: Metadata = { title: "New article" };

export default async function NewArticle() {
  await requireAdmin();
  return <ContentEditor {...await editorProps(newEditorData("article"))} />;
}
