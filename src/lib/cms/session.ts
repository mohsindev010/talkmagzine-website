/**
 * CMS session tokens (single admin password, Option A). Web Crypto only, so the same
 * code runs in proxy.ts and in server components and actions.
 *
 * Token: "<expiry seconds>.<HMAC>". The HMAC covers the expiry and a fingerprint of the
 * current password, so changing CMS_ADMIN_PASSWORD signs every session out.
 */
export const SESSION_COOKIE = "tt_cms";
export const SESSION_SECONDS = 60 * 60 * 12;

const enc = new TextEncoder();

function b64url(bytes: ArrayBuffer): string {
  let s = "";
  for (const b of new Uint8Array(bytes)) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(secret: string, message: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(await crypto.subtle.sign("HMAC", key, enc.encode(message)));
}

async function sha256(text: string): Promise<string> {
  return b64url(await crypto.subtle.digest("SHA-256", enc.encode(text)));
}

/** Constant-time string comparison (both sides are hashed first, so lengths match). */
export async function safeEqual(a: string, b: string): Promise<boolean> {
  const [x, y] = await Promise.all([sha256(a), sha256(b)]);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0 && x.length === y.length;
}

export type SessionConfig = { password: string; secret: string };

export function sessionConfig(env: Record<string, string | undefined> = process.env): SessionConfig | null {
  const password = env.CMS_ADMIN_PASSWORD;
  const secret = env.CMS_SESSION_SECRET;
  if (!password || password.length < 12 || !secret || secret.length < 32) return null;
  return { password, secret };
}

async function payload(cfg: SessionConfig, exp: number) {
  return `cms-admin|${exp}|${await sha256(cfg.password)}`;
}

export async function createToken(cfg: SessionConfig, now = Date.now()): Promise<string> {
  const exp = Math.floor(now / 1000) + SESSION_SECONDS;
  return `${exp}.${await hmac(cfg.secret, await payload(cfg, exp))}`;
}

export async function verifyToken(cfg: SessionConfig | null, token: string | undefined, now = Date.now()): Promise<boolean> {
  if (!cfg || !token) return false;
  const [expRaw, sig] = token.split(".");
  const exp = Number(expRaw);
  if (!Number.isInteger(exp) || !sig || exp * 1000 <= now) return false;
  return safeEqual(sig, await hmac(cfg.secret, await payload(cfg, exp)));
}

/** Only CMS addresses are allowed as the post-login destination (no open redirect). */
export function safeNext(next: string | null | undefined): string {
  return next && /^\/admin\/(?!login)[^\s\\]*$/.test(next) && !next.startsWith("//") ? next : "/admin/";
}
