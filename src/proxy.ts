import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, sessionConfig, verifyToken } from "@/lib/cms/session";

/**
 * Early redirect to the CMS sign-in page. This is a convenience only: every CMS page and
 * server action checks the session again with requireAdmin().
 */
export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/admin/login")) return NextResponse.next();
  const ok = await verifyToken(sessionConfig(), request.cookies.get(SESSION_COOKIE)?.value);
  if (ok) {
    const res = NextResponse.next();
    res.headers.set("X-Robots-Tag", "noindex, nofollow");
    res.headers.set("Cache-Control", "private, no-store");
    return res;
  }
  const url = request.nextUrl.clone();
  url.pathname = "/admin/login/";
  url.search = `?next=${encodeURIComponent(pathname + search)}`;
  return NextResponse.redirect(url);
}

export const config = { matcher: ["/admin", "/admin/:path*"] };
