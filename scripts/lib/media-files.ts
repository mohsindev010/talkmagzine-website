/**
 * Shared helpers for copying images into public/media/ (media library and article bodies).
 * Used by scripts/download-media.ts and scripts/download-article-images.ts.
 */
import { createHash } from "node:crypto";
import { mkdirSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, posix } from "node:path";

const MAX_BYTES = 25 * 1024 * 1024;
const TIMEOUT_MS = 30_000;

export const PUBLIC_DIR = "public";
export const MEDIA_PREFIX = "media";
const UPLOADS_MARKER = "/wp-content/uploads/";

export const ALLOWED: Record<string, string[]> = {
  ".jpg": ["image/jpeg"],
  ".jpeg": ["image/jpeg"],
  ".png": ["image/png"],
  ".gif": ["image/gif"],
  ".webp": ["image/webp"],
  ".avif": ["image/avif"],
  ".svg": ["image/svg+xml"],
};

/** Maps a WordPress upload URL to its public path, or explains why it can't. */
export function localPathFor(legacyUrl: string, fallbackName: string): { rel: string } | { error: string } {
  let u: URL;
  try {
    u = new URL(legacyUrl);
  } catch {
    return { error: "not a valid URL" };
  }
  const i = u.pathname.indexOf(UPLOADS_MARKER);
  if (i === -1) return { error: "not under /wp-content/uploads/" };
  let segments: string[];
  try {
    segments = decodeURIComponent(u.pathname.slice(i + UPLOADS_MARKER.length)).split("/");
  } catch {
    return { error: "undecodable path" };
  }
  const file = segments.pop() ?? "";
  // Folders must be WordPress's year/month (or other plain names); no traversal.
  if (segments.some((p) => !/^[A-Za-z0-9][A-Za-z0-9_-]*$/.test(p))) return { error: "unsafe folder name" };
  const ext = posix.extname(file).toLowerCase();
  if (!ALLOWED[ext]) return { error: `file type ${ext || "(none)"} not allowed` };
  const name = cleanFileName(file.slice(0, -ext.length), fallbackName);
  return { rel: posix.join(MEDIA_PREFIX, ...segments, `${name}${ext}`) };
}

/**
 * WordPress kept some odd names (a hidden byte-order mark, an en dash, an emoji-only name).
 * Local copies get plain ASCII names; the original address stays in media.legacyUrl.
 */
export function cleanFileName(stem: string, fallback: string): string {
  const cleaned = stem
    .normalize("NFKD")
    .replace(/\p{M}/gu, "") // accent marks left by NFKD
    .replace(/[^A-Za-z0-9._-]+/g, "-") // anything else, including invisible characters
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return cleaned || fallback;
}

/** SVGs are served from our own origin, so reject any that can run script. */
export function unsafeSvg(body: Buffer): string | null {
  const text = body.toString("utf8");
  if (/<script\b/i.test(text)) return "SVG contains <script>";
  if (/\son[a-z]+\s*=/i.test(text)) return "SVG contains an event handler attribute";
  if (/(href|src)\s*=\s*["']\s*javascript:/i.test(text)) return "SVG contains a javascript: link";
  if (/<foreignObject\b/i.test(text)) return "SVG contains <foreignObject>";
  return null;
}

export const sha256 = (b: Buffer) => createHash("sha256").update(b).digest("hex");

export async function fetchFile(url: string, attempt = 1): Promise<{ body: Buffer; type: string }> {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": "TalkTrendMigration/1.0", Accept: "image/*" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) {
      if (attempt < 4 && (res.status >= 500 || res.status === 429)) throw new Error(`retryable ${res.status}`);
      throw Object.assign(new Error(`HTTP ${res.status}`), { final: true });
    }
    const declared = Number(res.headers.get("content-length"));
    if (declared > MAX_BYTES) throw Object.assign(new Error(`larger than ${MAX_BYTES / 1024 / 1024} MB`), { final: true });
    const body = Buffer.from(await res.arrayBuffer());
    if (body.length > MAX_BYTES) throw Object.assign(new Error(`larger than ${MAX_BYTES / 1024 / 1024} MB`), { final: true });
    return { body, type: (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase() };
  } catch (err) {
    if ((err as { final?: boolean }).final || attempt >= 4) throw err;
    await new Promise((r) => setTimeout(r, 1500 * attempt));
    return fetchFile(url, attempt + 1);
  }
}

/** File extension for a served content type, or null if it isn't an allowed image type. */
export function extForType(type: string): string | null {
  const hit = Object.entries(ALLOWED).find(([ext, types]) => ext !== ".jpeg" && types.includes(type));
  return hit ? hit[0] : null;
}

/** Disk path for a public-relative path such as media/2026/03/x.jpg. */
export const diskPathFor = (rel: string) => join(PUBLIC_DIR, ...rel.split("/"));

/** Writes via a temporary file, so a crash never leaves a half-written image at the real path. */
export function writeAtomic(diskPath: string, body: Buffer) {
  mkdirSync(dirname(diskPath), { recursive: true });
  const tmp = `${diskPath}.part`;
  writeFileSync(tmp, body);
  renameSync(tmp, diskPath);
}
