"use server";

import { requireAdmin } from "@/lib/cms/auth";
import * as content from "@/lib/cms/content";
import type { EditorForm, EditorKind, SaveResult } from "@/lib/cms/editor-form";
import { getMediaItems, listMedia, uploadFile, type MediaItem, type UploadResult } from "@/lib/cms/media";

const kindOf = (k: string): EditorKind => (k === "page" ? "page" : "article");

export async function saveDraftAction(kind: EditorKind, id: number | null, form: EditorForm): Promise<SaveResult> {
  await requireAdmin();
  return content.saveDraft(kindOf(kind), id, form);
}

export async function publishAction(kind: EditorKind, id: number | null, form: EditorForm): Promise<SaveResult> {
  await requireAdmin();
  return content.publish(kindOf(kind), id, form);
}

export async function unpublishAction(kind: EditorKind, id: number): Promise<SaveResult> {
  await requireAdmin();
  return content.unpublish(kindOf(kind), id);
}

export async function discardDraftAction(kind: EditorKind, id: number): Promise<void> {
  await requireAdmin();
  await content.discardDraft(kindOf(kind), id);
}

export async function deleteAction(kind: EditorKind, id: number): Promise<{ ok: boolean; error?: string }> {
  await requireAdmin();
  return content.remove(kindOf(kind), id);
}

export async function revisionsAction(kind: EditorKind, id: number) {
  await requireAdmin();
  return content.listRevisions(kindOf(kind), id);
}

export async function revisionFormAction(kind: EditorKind, id: number, revisionId: number): Promise<EditorForm | null> {
  await requireAdmin();
  return content.revisionForm(kindOf(kind), id, revisionId);
}

export async function searchArticlesAction(q: string, excludeId?: number) {
  await requireAdmin();
  return content.searchArticleOptions(q, { excludeId });
}

export async function mediaPageAction(q: string, page: number): Promise<{ items: MediaItem[]; page: number; pages: number; total: number }> {
  await requireAdmin();
  return listMedia({ q, page, perPage: 24 });
}

export async function mediaByIdsAction(ids: number[]): Promise<MediaItem[]> {
  await requireAdmin();
  return getMediaItems(ids.filter((n) => Number.isInteger(n)));
}

export async function uploadAction(formData: FormData): Promise<UploadResult[]> {
  await requireAdmin();
  const files = formData.getAll("files").filter((f): f is File => f instanceof File);
  const out: UploadResult[] = [];
  for (const f of files) out.push(await uploadFile(f));
  return out;
}
