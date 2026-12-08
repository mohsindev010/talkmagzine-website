import "server-only";
import { env } from "@/lib/env";
import { getSiteSettings } from "@/lib/content/settings";
import { articleOptionsByIds, type EditorData } from "@/lib/cms/content";
import { emptyForm, type EditorKind } from "@/lib/cms/editor-form";
import { editorOptions } from "@/lib/cms/lists";
import { getMediaItems } from "@/lib/cms/media";
import type { EditorProps } from "@/components/cms/ContentEditor";

export function newEditorData(kind: EditorKind): EditorData {
  return { kind, id: null, form: emptyForm(), state: "draft", path: "/", hasDraft: false, draftSavedAt: null, updatedAt: null, publishedAt: null, lockedPath: false };
}

/** Everything the editor needs besides the item itself: options, previews and site facts. */
export async function editorProps(data: EditorData): Promise<EditorProps> {
  const [options, site, featured, related] = await Promise.all([
    data.kind === "article" ? editorOptions() : Promise.resolve({ categories: [], tags: [], authors: [] }),
    getSiteSettings(),
    data.form.featuredMediaId ? getMediaItems([data.form.featuredMediaId]) : Promise.resolve([]),
    articleOptionsByIds(data.form.relatedIds ?? []),
  ]);
  return { data, ...options, featured: featured[0] ?? null, related, timeZone: site.editorialTimezone, siteUrl: env.SITE_URL, siteName: site.name };
}
