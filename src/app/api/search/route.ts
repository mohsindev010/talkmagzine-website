import { NextResponse, type NextRequest } from "next/server";
import { searchStories } from "@/lib/content/queries";

export const dynamic = "force-dynamic";

/** Quick-search endpoint. Returns public stories only; never the corpus. */
export async function GET(request: NextRequest) {
  const q = (request.nextUrl.searchParams.get("q") ?? "").trim();
  const limit = Math.min(Math.max(Number(request.nextUrl.searchParams.get("limit")) || 6, 1), 20);
  if (q.length < 2) return NextResponse.json({ total: 0, results: [] });
  if (q.length > 200) return NextResponse.json({ error: "Query too long" }, { status: 400 });

  try {
    const { total, results } = await searchStories(q, { limit });
    return NextResponse.json(
      {
        total,
        results: results.map((r) => ({
          id: r.id,
          slug: r.slug,
          title: r.title,
          category: r.category?.name ?? null,
          image: r.image?.url ?? null,
        })),
      },
      { headers: { "Cache-Control": "public, max-age=60", "X-Robots-Tag": "noindex" } },
    );
  } catch (err) {
    console.error("search failed", err);
    return NextResponse.json({ error: "Search unavailable" }, { status: 503 });
  }
}
