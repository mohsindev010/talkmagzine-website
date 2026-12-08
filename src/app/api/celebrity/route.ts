import { NextResponse, type NextRequest } from "next/server";
import { lookupCelebrity } from "@/lib/tools/celebrity-api";

export const dynamic = "force-dynamic";

/** Simple per-visitor limit so the API quota can't be drained from one browser. */
const WINDOW = 60_000;
const LIMIT = 20;
const hits = new Map<string, number[]>();

function limited(ip: string): boolean {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > LIMIT;
}

/** Celebrity lookup for the tools: /api/celebrity/?name=Taylor+Swift */
export async function GET(request: NextRequest) {
  const name = (request.nextUrl.searchParams.get("name") ?? "").trim();
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ ok: false, error: "too-many" }, { status: 429 });
  const r = await lookupCelebrity(name);
  const status = r.ok ? 200 : r.error === "invalid-name" ? 400 : r.error === "not-configured" ? 503 : 502;
  return NextResponse.json(r, { status, headers: { "Cache-Control": r.ok ? "public, max-age=3600" : "no-store", "X-Robots-Tag": "noindex" } });
}
