"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/cms/auth";
import { deleteMedia, renameMedia, updateMediaText } from "@/lib/cms/media";

export async function renameMediaAction(id: number, name: string) {
  await requireAdmin();
  const r = await renameMedia(id, name);
  revalidatePath("/admin/media/");
  return r;
}

export async function updateMediaTextAction(id: number, alt: string, caption: string) {
  await requireAdmin();
  await updateMediaText(id, alt, caption);
  revalidatePath("/admin/media/");
  return { ok: true as const };
}

export async function deleteMediaAction(id: number) {
  await requireAdmin();
  const r = await deleteMedia(id);
  revalidatePath("/admin/media/");
  return r;
}
