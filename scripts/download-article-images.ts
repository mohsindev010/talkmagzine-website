/**
 * Copies images embedded in article and page bodies into public/media/ and
 * points the body HTML at the local copies.
 *
 *   pnpm media:articles              download, add media records, rewrite bodies
 *   pnpm media:articles --dry-run    report only; no files, records or body changes
 *
 * Where files go (same year/month layout as the media library):
 *   - WordPress uploads keep their WordPress path:
 *       …/wp-content/uploads/2026/03/x-300x200.jpg → /media/2026/03/x-300x200.jpg
 *   - Images hosted elsewhere (mostly temporary Google Docs links) are filed under the
 *     story's publication month and named after the story:
 *       /media/2026/03/how-to-master-pike-handstand-1.jpg
 *
 * Each copied image gets a media record (legacyUrl = original address), so it shows up
 * in the CMS media library. Each changed body gets a "system" revision.
 * Run after `pnpm media:download`. Repeatable: rewritten images are skipped.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { eq, isNotNull, like } from "drizzle-orm";
import { db, pool, schema as s } from "../src/db";
import { isLocalMedia, listImageSources, rewriteImageSources } from "../src/lib/content/media-rewrite";
import { ALLOWED, MEDIA_PREFIX, cleanFileName, diskPathFor, extForType, fetchFile, localPathFor, sha256, unsafeSvg, writeAtomic } from "./lib/media-files";

const DRY = process.argv.includes("--dry-run");
const OUT = join("scripts", "import-wordpress", "out");

type Doc = { entity: "article" | "page"; id: number; name: string; date: Date; bodyHtml: string };
type ImageEntry = { src: string; usedIn: string[]; outcome: "reused" | "downloaded" | "would-download" | "failed" | "rejected"; localPath?: string; reason?: string };

/** Local path for an image hosted outside WordPress: story month + story name + position. */
function externalPath(doc: Doc, position: number, ext: string): string {
  const y = String(doc.date.getUTCFullYear());
  const m = String(doc.date.getUTCMonth() + 1).padStart(2, "0");
  const stem = cleanFileName(doc.name, `${doc.entity}-${doc.id}`).slice(0, 60).replace(/[-.]+$/, "");
  return posix.join(MEDIA_PREFIX, y, m, `${stem}-${position}${ext}`);
}

/** Avoids overwriting a different file that already sits at the chosen path. */
function freePath(rel: string, body: Buffer): string {
  const disk = diskPathFor(rel);
  if (!existsSync(disk) || sha256(readFileSync(disk)) === sha256(body)) return rel;
  const ext = posix.extname(rel);
  return freePath(`${rel.slice(0, -ext.length)}-b${ext}`, body);
}

async function main() {
  const started = new Date();

  // Known copies: every media record that already has a local file.
  const known = new Map<string, string>();
  for (const m of await db.select({ legacyUrl: s.media.legacyUrl, url: s.media.url }).from(s.media).where(isNotNull(s.media.url))) {
    if (m.legacyUrl && m.url) known.set(m.legacyUrl, m.url);
  }

  const articles = await db
    .select({ id: s.articles.id, slug: s.articles.slug, publishedAt: s.articles.publishedAt, createdAt: s.articles.createdAt, bodyHtml: s.articles.bodyHtml })
    .from(s.articles)
    .where(like(s.articles.bodyHtml, "%<img%"));
  const pages = await db
    .select({ id: s.pages.id, path: s.pages.path, publishedAt: s.pages.publishedAt, createdAt: s.pages.createdAt, bodyHtml: s.pages.bodyHtml })
    .from(s.pages)
    .where(like(s.pages.bodyHtml, "%<img%"));
  const docs: Doc[] = [
    ...articles.map((a) => ({ entity: "article" as const, id: a.id, name: a.slug, date: a.publishedAt ?? a.createdAt, bodyHtml: a.bodyHtml })),
    ...pages.map((p) => ({ entity: "page" as const, id: p.id, name: p.path.replace(/\//g, " ").trim() || "page", date: p.publishedAt ?? p.createdAt, bodyHtml: p.bodyHtml })),
  ];

  const images = new Map<string, ImageEntry>();
  for (const doc of docs) {
    let external = 0;
    for (const src of listImageSources(doc.bodyHtml)) {
      if (isLocalMedia(src)) continue;
      const label = `${doc.entity}:${doc.name}`;
      const seen = images.get(src);
      if (seen) {
        if (!seen.usedIn.includes(label)) seen.usedIn.push(label);
        continue;
      }
      const entry: ImageEntry = { src, usedIn: [label], outcome: "failed" };
      images.set(src, entry);

      if (known.has(src)) {
        Object.assign(entry, { outcome: "reused", localPath: known.get(src) });
        continue;
      }

      const wp = localPathFor(src, `${doc.entity}-${doc.id}-image`);
      const isWp = !("error" in wp);
      if (!isWp) external++;
      if (DRY) {
        Object.assign(entry, { outcome: "would-download", localPath: isWp ? `/${wp.rel}` : `/${externalPath(doc, external, ".(type)")}` });
        continue;
      }

      try {
        const { body, type } = await fetchFile(src);
        const ext = isWp ? posix.extname(wp.rel).toLowerCase() : extForType(type);
        if (!ext || !ALLOWED[ext]?.includes(type)) {
          Object.assign(entry, { outcome: "rejected", reason: `server sent ${type || "no type"}` });
          continue;
        }
        if (ext === ".svg" && unsafeSvg(body)) {
          Object.assign(entry, { outcome: "rejected", reason: unsafeSvg(body) });
          continue;
        }
        const rel = freePath(isWp ? wp.rel : externalPath(doc, external, ext), body);
        writeAtomic(diskPathFor(rel), body);
        const url = `/${rel}`;
        await db.insert(s.media).values({
          legacyUrl: src,
          url,
          filename: posix.basename(rel),
          mimeType: type,
          checksum: sha256(body),
          alt: "", // body images carry their own alt text in the HTML
          rightsNotes: `Copied from an article body (${label}). Source: ${new URL(src).hostname}.`,
        });
        known.set(src, url);
        Object.assign(entry, { outcome: "downloaded", localPath: url });
      } catch (err) {
        Object.assign(entry, { outcome: "failed", reason: (err as Error).message });
      }
    }
  }

  // Rewrite bodies that now have local copies.
  let rewritten = 0;
  if (!DRY) {
    for (const doc of docs) {
      const r = rewriteImageSources(doc.bodyHtml, (src) => known.get(src));
      if (!r.replaced) continue;
      const now = new Date();
      await db.transaction(async (tx) => {
        // importedAt moves with updatedAt: this is a system change, not an editor's edit,
        // so the importer must not treat the story as edited in the CMS.
        if (doc.entity === "article") {
          await tx.update(s.articles).set({ bodyHtml: r.html, updatedAt: now, importedAt: now }).where(eq(s.articles.id, doc.id));
        } else {
          await tx.update(s.pages).set({ bodyHtml: r.html, updatedAt: now, importedAt: now }).where(eq(s.pages.id, doc.id));
        }
        await tx.insert(s.revisions).values({
          entity: doc.entity,
          entityId: doc.id,
          source: "system",
          snapshot: { bodyHtml: r.html },
          note: `Body images copied to local media (${r.replaced} replaced${r.unresolved.length ? `, ${r.unresolved.length} still remote` : ""})`,
        });
      });
      rewritten++;
    }
  }

  const list = [...images.values()];
  const count = (o: ImageEntry["outcome"]) => list.filter((e) => e.outcome === o).length;
  const summary = {
    started: started.toISOString(),
    finished: new Date().toISOString(),
    mode: DRY ? "dry-run" : "normal",
    documentsWithImages: docs.length,
    distinctRemoteImages: list.length,
    reusedFromLibrary: count("reused"),
    downloaded: count("downloaded"),
    wouldDownload: count("would-download"),
    failed: count("failed"),
    rejected: count("rejected"),
    bodiesRewritten: rewritten,
  };
  const problems = list.filter((e) => e.outcome === "failed" || e.outcome === "rejected");
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "article-images-report-latest.json"), JSON.stringify({ summary, images: list }, null, 2));
  writeFileSync(
    join(OUT, "article-images-report-latest.md"),
    [
      "# Article image report",
      "",
      ...Object.entries(summary).map(([k, v]) => `- **${k}**: ${v}`),
      "",
      `## Failed or rejected (${problems.length})`,
      "",
      problems.length ? "| used in | reason | source |\n|---|---|---|" : "None.",
      ...problems.map((e) => `| ${e.usedIn.join(", ")} | ${e.reason} | ${e.src} |`),
      "",
      "Images that failed keep their original address in the article until a later run succeeds.",
      "",
      "## All images",
      "",
      "| outcome | local path | used in |",
      "|---|---|---|",
      ...list.map((e) => `| ${e.outcome} | ${e.localPath ?? "—"} | ${e.usedIn.join(", ")} |`),
    ].join("\n"),
  );
  console.log(summary);
  console.log(`Report: ${join(OUT, "article-images-report-latest.md")}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
