"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/cms/auth";
import { remove } from "@/lib/cms/content";
import type { EditorKind } from "@/lib/cms/editor-form";

export async function deleteFromList(kind: EditorKind, id: number): Promise<void> {
  await requireAdmin();
  await remove(kind === "page" ? "page" : "article", id);
  revalidatePath(kind === "page" ? "/admin/pages/" : "/admin/articles/");
}
