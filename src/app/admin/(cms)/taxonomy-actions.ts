"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/cms/auth";
import * as t from "@/lib/cms/taxonomy";
import type { ActionState } from "@/components/cms/ActionForm";

export async function saveCategoryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const r = await t.saveCategory(fd);
  revalidatePath("/admin/categories/");
  return r;
}
export async function deleteCategoryAction(id: number) {
  await requireAdmin();
  await t.deleteCategory(id);
  revalidatePath("/admin/categories/");
}
export async function saveAuthorAction(_: ActionState, fd: FormData): Promise<ActionState> {
  await requireAdmin();
  const r = await t.saveAuthor(fd);
  revalidatePath("/admin/authors/");
  return r;
}
export async function deleteAuthorAction(id: number) {
  await requireAdmin();
  await t.deleteAuthor(id);
  revalidatePath("/admin/authors/");
}
