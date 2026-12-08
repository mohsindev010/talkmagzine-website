/**
 * Links author photos in public/media/authors/ to author profiles, and fills in the
 * role and bio the owner approved from the design.
 *
 *   pnpm media:authors
 *
 * WordPress hides its user list, so author photos can't be imported. Photos the owner
 * has confirmed are listed below. Each gets a media-library record and becomes the
 * author's portrait. Repeatable: a photo already linked is left alone, and an editor's
 * own choice of portrait in the CMS is never replaced.
 */
import { existsSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, pool, schema as s } from "../src/db";
import { diskPathFor, sha256 } from "./lib/media-files";

const PORTRAITS = [
  {
    author: "jabeen",
    file: "media/authors/jabeen-sahiba.webp",
    alt: "Jabeen Sahiba",
    rights: "Author photo from the approved design; the site owner confirmed it shows the author (2026-12-07).",
    // Role and bio from the design's author box; the owner confirmed them as correct (2026-12-07).
    role: "Staff Writer, Celebrity Bios & Business",
    bio: "The TalkTrend editorial team specialises in celebrity profiles, net worth investigations, and the untold stories behind Britain’s biggest names.",
  },
];

async function main() {
  for (const p of PORTRAITS) {
    const [author] = await db.select().from(s.authors).where(eq(s.authors.slug, p.author));
    if (!author) {
      console.log(`skip ${p.author}: no such author`);
      continue;
    }
    const disk = diskPathFor(p.file);
    if (!existsSync(disk)) throw new Error(`Missing file ${p.file}`);
    const body = readFileSync(disk);
    const url = `/${p.file}`;

    let [media] = await db.select().from(s.media).where(eq(s.media.url, url));
    if (!media) {
      [media] = await db
        .insert(s.media)
        .values({ url, filename: p.file.split("/").pop(), mimeType: "image/webp", checksum: sha256(body), alt: p.alt, rightsNotes: p.rights })
        .returning();
      console.log(`media record added for ${url}`);
    }

    if (author.portraitId === media.id) {
      console.log(`${p.author}: already linked`);
    } else if (author.portraitId) {
      console.log(`${p.author}: has a different portrait chosen in the CMS; left alone`);
    } else {
      await db.update(s.authors).set({ portraitId: media.id, updatedAt: new Date() }).where(eq(s.authors.id, author.id));
      console.log(`${p.author}: portrait linked`);
    }

    // Filled only while no role is set, so a role or bio edited in the CMS is never replaced.
    if (author.editorialRole) {
      console.log(`${p.author}: role already set; profile left alone`);
    } else {
      await db.update(s.authors).set({ editorialRole: p.role, bio: p.bio, updatedAt: new Date() }).where(eq(s.authors.id, author.id));
      console.log(`${p.author}: role and bio filled in`);
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(() => pool.end());
