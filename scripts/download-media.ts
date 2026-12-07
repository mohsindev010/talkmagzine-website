/**
 * Copies the media library from WordPress into public/media/, mirroring the
 * WordPress year/month folders:
 *
 *   https://talktrendmagazine.com/wp-content/uploads/2026/03/ghetts.jpg
 *     → public/media/2026/03/ghetts.jpg  (served at /media/2026/03/ghetts.jpg)
 *
 *   pnpm media:download              download missing files and point media.url at them
 *   pnpm media:download --dry-run    list what would be downloaded; no files or database writes
 *   pnpm media:download --force      download again even when a verified local copy exists
 *   pnpm media:download --limit=20   only the first N records (for a quick check)
 *
 * Read-only against WordPress. Repeatable: a file already on disk whose checksum
 * matches the database is skipped. media.legacyUrl is never changed, so the
 * original address stays on record for redirects and audits.
 * Every run writes out/media-report-latest.md and .json.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, posix } from "node:path";
import { asc, eq, isNotNull } from "drizzle-orm";
import { db, pool, schema as s } from "../src/db";
import { ALLOWED, diskPathFor, fetchFile, localPathFor, sha256, unsafeSvg, writeAtomic } from "./lib/media-files";

const argv = process.argv.slice(2);
const DRY = argv.includes("--dry-run");
const FORCE = argv.includes("--force");
const LIMIT = Number(argv.find((a) => a.startsWith("--limit="))?.split("=")[1]) || Infinity;
const CONCURRENCY = 4; // be polite to the live server
const OUT = join("scripts", "import-wordpress", "out");

type Outcome = "downloaded" | "skipped-verified" | "would-download" | "failed" | "rejected";
type Row = { id: number; legacyUrl: string; url: string | null; checksum: string | null };
type Entry = { id: number; legacyUrl: string; localPath?: string; outcome: Outcome; bytes?: number; reason?: string };

/** Local paths claimed so far in this run; a second record wanting the same path gets its id appended. */
const claimed = new Map<string, number>();

function claimPath(rel: string, id: number): string {
  const owner = claimed.get(rel.toLowerCase()); // case-insensitive: Windows and macOS disks are
  if (owner === undefined || owner === id) {
    claimed.set(rel.toLowerCase(), id);
    return rel;
  }
  const ext = posix.extname(rel);
  return claimPath(`${rel.slice(0, -ext.length)}-${id}${ext}`, id);
}

async function processRow(row: Row): Promise<Entry> {
  const base = { id: row.id, legacyUrl: row.legacyUrl };
  // Already copied (and possibly moved into its folder by media:organize): verify and skip.
  if (!FORCE && row.url && row.checksum) {
    const current = diskPathFor(row.url.replace(/^\//, ""));
    if (existsSync(current) && sha256(readFileSync(current)) === row.checksum) {
      return { ...base, localPath: row.url, outcome: "skipped-verified" };
    }
  }
  const mapped = localPathFor(row.legacyUrl, `media-${row.id}`);
  if ("error" in mapped) return { ...base, outcome: "rejected", reason: mapped.error };
  mapped.rel = claimPath(mapped.rel, row.id);

  const publicUrl = `/${mapped.rel}`;
  const diskPath = diskPathFor(mapped.rel);

  if (DRY) return { ...base, localPath: publicUrl, outcome: "would-download" };

  try {
    const { body, type } = await fetchFile(row.legacyUrl);
    const ext = posix.extname(mapped.rel).toLowerCase();
    if (!ALLOWED[ext].includes(type)) return { ...base, outcome: "rejected", reason: `server sent ${type || "no type"} for a ${ext} file` };
    if (ext === ".svg") {
      const problem = unsafeSvg(body);
      if (problem) return { ...base, outcome: "rejected", reason: problem };
    }
    writeAtomic(diskPath, body);
    await db
      .update(s.media)
      .set({ url: publicUrl, checksum: sha256(body), updatedAt: new Date() })
      .where(eq(s.media.id, row.id));
    return { ...base, localPath: publicUrl, outcome: "downloaded", bytes: body.length };
  } catch (err) {
    return { ...base, outcome: "failed", reason: (err as Error).message };
  }
}

async function main() {
  const started = new Date();
  const rows = (
    await db
      .select({ id: s.media.id, legacyUrl: s.media.legacyUrl, url: s.media.url, checksum: s.media.checksum })
      .from(s.media)
      .where(isNotNull(s.media.legacyUrl))
      .orderBy(asc(s.media.id))
  ).slice(0, LIMIT) as Row[];

  console.log(`${rows.length} media records${DRY ? " (dry run)" : ""}`);
  const entries: Entry[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < rows.length) {
        const row = rows[next++];
        const e = await processRow(row);
        entries.push(e);
        if (entries.length % 25 === 0 || e.outcome === "failed" || e.outcome === "rejected") {
          console.log(`  ${entries.length}/${rows.length}${e.reason ? `  ${e.outcome}: ${e.legacyUrl} (${e.reason})` : ""}`);
        }
      }
    }),
  );
  entries.sort((a, b) => a.id - b.id);

  const count = (o: Outcome) => entries.filter((e) => e.outcome === o).length;
  const bytes = entries.reduce((n, e) => n + (e.bytes ?? 0), 0);
  const summary = {
    started: started.toISOString(),
    finished: new Date().toISOString(),
    mode: DRY ? "dry-run" : FORCE ? "force" : "normal",
    total: rows.length,
    downloaded: count("downloaded"),
    skippedVerified: count("skipped-verified"),
    wouldDownload: count("would-download"),
    failed: count("failed"),
    rejected: count("rejected"),
    downloadedMB: Math.round((bytes / 1024 / 1024) * 10) / 10,
  };
  const problems = entries.filter((e) => e.outcome === "failed" || e.outcome === "rejected");

  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, "media-report-latest.json"), JSON.stringify({ summary, entries }, null, 2));
  writeFileSync(
    join(OUT, "media-report-latest.md"),
    [
      `# Media download report`,
      ``,
      ...Object.entries(summary).map(([k, v]) => `- **${k}**: ${v}`),
      ``,
      `## Failed or rejected (${problems.length})`,
      ``,
      problems.length ? `| id | outcome | reason | source |\n|---|---|---|---|` : `None.`,
      ...problems.map((e) => `| ${e.id} | ${e.outcome} | ${e.reason} | ${e.legacyUrl} |`),
      ``,
      `Records that failed keep using their WordPress address until a later run succeeds.`,
    ].join("\n"),
  );
  console.log(summary);
  console.log(`Report: ${join(OUT, "media-report-latest.md")}`);
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
