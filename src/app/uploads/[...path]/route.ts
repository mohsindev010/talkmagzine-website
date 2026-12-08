import { lookupUpload } from "@/lib/cms/media";

/**
 * Serves files at their CMS addresses (/uploads/<name>). Uploaded bytes come from the
 * database; a renamed imported file is read from its original place under public/.
 * Deleted files have no addresses left and return 404.
 */
export async function GET(request: Request, { params }: RouteContext<"/uploads/[...path]">) {
  const { path } = await params;
  const p = `/uploads/${path.map((seg) => decodeURIComponent(seg)).join("/")}`.toLowerCase();
  const found = await lookupUpload(p);
  if (!found) return new Response("Not found", { status: 404 });

  const headers = new Headers({
    "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (found.kind === "blob") {
    headers.set("Content-Type", found.mimeType);
    return new Response(new Uint8Array(found.data), { headers });
  }
  const upstream = await fetch(new URL(found.storagePath, request.url));
  if (!upstream.ok || !upstream.body) return new Response("Not found", { status: 404 });
  headers.set("Content-Type", found.mimeType ?? upstream.headers.get("Content-Type") ?? "application/octet-stream");
  return new Response(upstream.body, { headers });
}
