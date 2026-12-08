import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, SESSION_SECONDS, createToken, safeEqual, safeNext, sessionConfig, verifyToken } from "./session";

/** True when the request carries a valid CMS session. */
export async function isSignedIn(): Promise<boolean> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return verifyToken(sessionConfig(), token);
}

/**
 * Every CMS page and every CMS server action calls this first. proxy.ts only redirects
 * early; this is the real check, because server actions can be called directly.
 */
export async function requireAdmin(): Promise<void> {
  if (!(await isSignedIn())) redirect("/admin/login/");
}

// Wrong-password throttle: 5 attempts per 15 minutes per client address (per server instance).
const attempts = new Map<string, { count: number; resetAt: number }>();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;

async function clientKey(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip") || "local";
}

export type LoginResult = { error: string } | undefined;

export async function signIn(password: string, next: string): Promise<LoginResult> {
  const cfg = sessionConfig();
  if (!cfg) return { error: "The CMS is locked: set CMS_ADMIN_PASSWORD and CMS_SESSION_SECRET on the server." };

  const key = await clientKey();
  const now = Date.now();
  const entry = attempts.get(key);
  if (entry && entry.resetAt > now && entry.count >= MAX_ATTEMPTS) {
    const minutes = Math.ceil((entry.resetAt - now) / 60000);
    return { error: `Too many wrong passwords. Try again in ${minutes} minute${minutes === 1 ? "" : "s"}.` };
  }
  if (!(await safeEqual(password, cfg.password))) {
    const fresh = !entry || entry.resetAt <= now;
    attempts.set(key, { count: fresh ? 1 : entry.count + 1, resetAt: fresh ? now + WINDOW_MS : entry.resetAt });
    return { error: "That password is not right." };
  }
  attempts.delete(key);

  (await cookies()).set(SESSION_COOKIE, await createToken(cfg), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/admin",
    maxAge: SESSION_SECONDS,
  });
  redirect(safeNext(next));
}

export async function signOut(): Promise<void> {
  (await cookies()).delete({ name: SESSION_COOKIE, path: "/admin" });
  redirect("/admin/login/");
}
