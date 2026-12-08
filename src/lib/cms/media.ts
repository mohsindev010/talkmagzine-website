import "server-only";
import { unlink } from "node:fs/promises";
import path from "node:path";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { slugify } from "@/lib/content/html";
import { imageInfo } from "./image-info";

export const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
export const UPLOAD_PREFIX = "/uploads/";

export type MediaItem = {
  id: number;
  url: string;
  filename: string;
  alt: string;
  width: number | null;
  height: number | null;
  mimeType: string | null;
  byteSize: number | null;
  uploaded: boolean;
  createdAt: string;
};

const columns = {
  id: s.media.id,
  url: s.media.url,
  legacyUrl: s.media.legacyUrl,
  filename: s.media.filename,
  alt: s.media.alt,
  width: s.media.width,
  height: s.media.height,
  mimeType: s.media.mimeType,
  byteSize: s.media.byteSize,
  storagePath: s.media.storagePath,
  createdAt: s.media.createdAt,
};

type Row = { id: number; url: string | null; legacyUrl: string | null; filename: string | null; alt: string; width: number | null; height: number | null; mimeType: string | null; byteSize: number | null; storagePath: string | null; createdAt: Date };

function toItem(r: Row): MediaItem {
  const url = r.url ?? r.legacyUrl ?? "";
  return {
    id: r.id,
    url,
    filename: r.filename ?? url.split("/").pop() ?? `media-${r.id}`,
    alt: r.alt,
    width: r.width,
    height: r.height,
    mimeType: r.mimeType,
    byteSize: r.byteSize,
    uploaded: !r.storagePath,
    createdAt: r.createdAt.toISOString(),
  };
}

export async function listMedia(opts: { q?: string; page?: number; perPage?: number; unused?: boolean }) {
  const perPage = Math.min(Math.max(opts.perPage ?? 40, 1), 100);
  const page = Math.max(opts.page ?? 1, 1);
  const q = opts.q?.trim();
  const where = and(
    q ? or(ilike(s.media.url, `%${q}%`), ilike(s.media.filename, `%${q}%`), ilike(s.media.alt, `%${q}%`)) : undefined,
    opts.unused
      ? and(
          sql`not exists (select 1 from ${s.articles} where ${s.articles.featuredMediaId} = ${s.media.id})`,
          sql`not exists (select 1 from ${s.authors} where ${s.authors.portraitId} = ${s.media.id})`,
        )
      : undefined,
  );
  const [rows, [{ total }]] = await Promise.all([
    db.select(columns).from(s.media).where(where).orderBy(desc(s.media.createdAt), desc(s.media.id)).limit(perPage).offset((page - 1) * perPage),
    db.select({ total: count() }).from(s.media).where(where),
  ]);
  return { items: rows.map(toItem), total, page, pages: Math.max(1, Math.ceil(total / perPage)) };
}

export async function getMediaItems(ids: number[]): Promise<MediaItem[]> {
  if (!ids.length) return [];
  const rows = await db.select(columns).from(s.media).where(sql`${s.media.id} in ${ids}`);
  return rows.map(toItem);
}

export type MediaDetail = MediaItem & {
  caption: string | null;
  paths: { path: string; current: boolean; kind: "upload" | "file" | "original" }[];
  usage: { featured: number; portraits: number; inText: number };
};

export async function getMediaDetail(id: number): Promise<MediaDetail | null> {
  const [r] = await db.select({ ...columns, caption: s.media.caption }).from(s.media).where(eq(s.media.id, id));
  if (!r) return null;
  const item = toItem(r);
  const uploadPaths = await db.select({ path: s.mediaPaths.path }).from(s.mediaPaths).where(eq(s.mediaPaths.mediaId, id)).orderBy(desc(s.mediaPaths.createdAt));
  const paths: MediaDetail["paths"] = uploadPaths.map((p) => ({ path: p.path, current: p.path === item.url, kind: "upload" as const }));
  if (r.storagePath) paths.push({ path: r.storagePath, current: r.storagePath === item.url, kind: "file" });
  if (r.legacyUrl) paths.push({ path: r.legacyUrl, current: false, kind: "original" });

  const allPaths = [...uploadPaths.map((p) => p.path), ...(r.storagePath ? [r.storagePath] : [])];
  const [[featured], [portraits], inText] = await Promise.all([
    db.select({ n: count() }).from(s.articles).where(eq(s.articles.featuredMediaId, id)),
    db.select({ n: count() }).from(s.authors).where(eq(s.authors.portraitId, id)),
    allPaths.length
      ? db
          .select({ n: count() })
          .from(s.articles)
          .where(or(...allPaths.map((p) => sql`position(${p} in ${s.articles.bodyHtml}) > 0`)))
          .then(([x]) => x.n)
      : Promise.resolve(0),
  ]);
  return { ...item, caption: r.caption, paths, usage: { featured: featured.n, portraits: portraits.n, inText } };
}

/** "/uploads/<name>.<ext>", made unique against every address any file has ever had. */
async function freeUploadPath(base: string, ext: string, exceptMediaId?: number): Promise<string> {
  const stem = slugify(base).slice(0, 80) || "image";
  for (let n = 1; n < 500; n++) {
    const candidate = `${UPLOAD_PREFIX}${n === 1 ? stem : `${stem}-${n}`}.${ext}`;
    const [taken] = await db.select({ mediaId: s.mediaPaths.mediaId }).from(s.mediaPaths).where(eq(s.mediaPaths.path, candidate));
    if (!taken || taken.mediaId === exceptMediaId) return candidate;
  }
  throw new Error("Could not find a free file name.");
}

export type UploadResult = { ok: true; item: MediaItem } | { ok: false; name: string; error: string };

export async function uploadFile(file: File, alt = ""): Promise<UploadResult> {
  const name = file.name || "image";
  if (file.size > MAX_UPLOAD_BYTES) return { ok: false, name, error: `is larger than ${MAX_UPLOAD_BYTES / 1024 / 1024} MB.` };
  if (file.size === 0) return { ok: false, name, error: "is empty." };
  const data = Buffer.from(await file.arrayBuffer());
  const info = imageInfo(data);
  if (!info) return { ok: false, name, error: "is not a JPEG, PNG, WebP, GIF or AVIF image." };

  const stem = name.replace(/\.[a-z0-9]+$/i, "");
  const url = await freeUploadPath(stem, info.ext);
  const item = await db.transaction(async (tx) => {
    const [m] = await tx
      .insert(s.media)
      .values({ url, filename: url.slice(UPLOAD_PREFIX.length), mimeType: info.mime, width: info.width, height: info.height, alt: alt.trim(), byteSize: data.length })
      .returning(columns);
    await tx.insert(s.mediaBlobs).values({ mediaId: m.id, data });
    await tx.insert(s.mediaPaths).values({ path: url, mediaId: m.id });
    return m;
  });
  return { ok: true, item: toItem(item) };
}

/**
 * Gives a file a new /uploads/ address. Every earlier address keeps working until the
 * file is deleted, so pages that already use an old path don't break.
 */
export async function renameMedia(id: number, newName: string): Promise<{ ok: true; url: string } | { ok: false; error: string }> {
  const [m] = await db.select(columns).from(s.media).where(eq(s.media.id, id));
  if (!m) return { ok: false, error: "This file no longer exists." };
  const current = m.url ?? m.legacyUrl ?? "";
  const ext = (current.match(/\.([a-z0-9]+)$/i)?.[1] ?? "jpg").toLowerCase();
  const stem = newName.trim().replace(/^.*\//, "").replace(new RegExp(`\\.${ext}$`, "i"), "");
  if (!slugify(stem)) return { ok: false, error: "Type a name using letters or numbers." };
  const wanted = `${UPLOAD_PREFIX}${slugify(stem).slice(0, 80)}.${ext}`;
  if (wanted === current) return { ok: true, url: current };

  const [owner] = await db.select({ mediaId: s.mediaPaths.mediaId }).from(s.mediaPaths).where(eq(s.mediaPaths.path, wanted));
  if (owner && owner.mediaId !== id) return { ok: false, error: `${wanted} is already used by another file. Choose a different name.` };

  await db.transaction(async (tx) => {
    await tx.insert(s.mediaPaths).values({ path: wanted, mediaId: id }).onConflictDoNothing();
    await tx.update(s.media).set({ url: wanted, filename: wanted.slice(UPLOAD_PREFIX.length), updatedAt: new Date() }).where(eq(s.media.id, id));
  });
  return { ok: true, url: wanted };
}

export async function updateMediaText(id: number, alt: string, caption: string) {
  await db.update(s.media).set({ alt: alt.trim(), caption: caption.trim() || null, updatedAt: new Date() }).where(eq(s.media.id, id));
}

/**
 * Deletes the file and every address it has had. Featured images and author photos that
 * used it are cleared. Imported files under public/ are removed from disk too (locally;
 * commit that removal to take it out of production).
 */
export async function deleteMedia(id: number): Promise<{ ok: boolean; error?: string }> {
  const [m] = await db.select({ storagePath: s.media.storagePath }).from(s.media).where(eq(s.media.id, id));
  if (!m) return { ok: true };
  await db.delete(s.media).where(eq(s.media.id, id));
  if (m.storagePath?.startsWith("/media/")) {
    const publicDir = path.join(process.cwd(), "public");
    const file = path.join(publicDir, ...m.storagePath.split("/").filter(Boolean));
    if (file.startsWith(publicDir + path.sep)) await unlink(file).catch(() => undefined);
  }
  return { ok: true };
}

/** What /uploads/<path> serves. */
export async function lookupUpload(p: string) {
  const [row] = await db
    .select({ id: s.media.id, mimeType: s.media.mimeType, storagePath: s.media.storagePath })
    .from(s.mediaPaths)
    .innerJoin(s.media, eq(s.media.id, s.mediaPaths.mediaId))
    .where(eq(s.mediaPaths.path, p));
  if (!row) return null;
  if (row.storagePath) return { kind: "file" as const, storagePath: row.storagePath, mimeType: row.mimeType };
  const [blob] = await db.select({ data: s.mediaBlobs.data }).from(s.mediaBlobs).where(eq(s.mediaBlobs.mediaId, row.id));
  return blob ? { kind: "blob" as const, data: blob.data, mimeType: row.mimeType ?? "application/octet-stream" } : null;
}
