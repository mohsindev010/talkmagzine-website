import "server-only";
import { asc, count, eq, sql } from "drizzle-orm";
import { db, schema as s } from "@/db";
import { slugify } from "@/lib/content/html";

export type FormState = { ok: boolean; message: string; id?: number } | undefined;

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const isUnique = (e: unknown) => (e as { code?: string })?.code === "23505";

function slugOf(fd: FormData, name: string): string | { error: string } {
  const slug = (str(fd, "slug") || slugify(name)).toLowerCase();
  return SLUG_RE.test(slug) ? slug : { error: "The URL name may use lowercase letters, numbers and single hyphens only." };
}

// ---------------------------------------------------------------- categories

export async function listCategories() {
  return db
    .select({
      id: s.categories.id,
      name: s.categories.name,
      slug: s.categories.slug,
      description: s.categories.description,
      seoTitle: s.categories.seoTitle,
      seoDescription: s.categories.seoDescription,
      indexable: s.categories.indexable,
      displayOrder: s.categories.displayOrder,
      articles: sql<number>`(select count(*) from ${s.articles} where ${s.articles.primaryCategoryId} = ${s.categories.id})`.mapWith(Number),
    })
    .from(s.categories)
    .orderBy(asc(s.categories.displayOrder), asc(s.categories.name));
}

export async function saveCategory(fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name");
  if (!name) return { ok: false, message: "Add a name." };
  const slug = slugOf(fd, name);
  if (typeof slug !== "string") return { ok: false, message: slug.error };
  const values = {
    name,
    slug,
    description: str(fd, "description") || null,
    seoTitle: str(fd, "seoTitle") || null,
    seoDescription: str(fd, "seoDescription") || null,
    indexable: fd.get("indexable") === "on",
    displayOrder: Number(fd.get("displayOrder")) || 0,
    updatedAt: new Date(),
  };
  try {
    if (id) {
      await db.update(s.categories).set(values).where(eq(s.categories.id, id));
      return { ok: true, message: `Saved “${name}”.`, id };
    }
    const [row] = await db.insert(s.categories).values(values).returning({ id: s.categories.id });
    return { ok: true, message: `Created “${name}”.`, id: row.id };
  } catch (e) {
    if (isUnique(e)) return { ok: false, message: `Another category already uses /category/${slug}/.` };
    throw e;
  }
}

/** Articles in a deleted category keep their other details and show no category. */
export async function deleteCategory(id: number) {
  await db.delete(s.categories).where(eq(s.categories.id, id));
}

// ---------------------------------------------------------------- tags

export async function listAuthors() {
  return db
    .select({
      id: s.authors.id,
      name: s.authors.name,
      slug: s.authors.slug,
      role: s.authors.editorialRole,
      portrait: s.media.url,
      articles: sql<number>`(select count(*) from ${s.articleAuthors} where ${s.articleAuthors.authorId} = ${s.authors.id})`.mapWith(Number),
    })
    .from(s.authors)
    .leftJoin(s.media, eq(s.media.id, s.authors.portraitId))
    .orderBy(asc(s.authors.name));
}

export async function getAuthor(id: number) {
  const [a] = await db.select().from(s.authors).where(eq(s.authors.id, id));
  if (!a) return null;
  const [portrait] = a.portraitId ? await db.select({ id: s.media.id, url: s.media.url, alt: s.media.alt }).from(s.media).where(eq(s.media.id, a.portraitId)) : [];
  return { ...a, portrait: portrait ?? null };
}

export async function saveAuthor(fd: FormData): Promise<FormState> {
  const id = Number(fd.get("id")) || null;
  const name = str(fd, "name");
  if (!name) return { ok: false, message: "Add a name." };
  const slug = slugOf(fd, name);
  if (typeof slug !== "string") return { ok: false, message: slug.error };
  const links: { label: string; url: string }[] = [];
  for (const line of str(fd, "links").split("\n")) {
    const m = /^(.+?)\s*[|,]\s*(https?:\/\/\S+)$/.exec(line.trim());
    if (m) links.push({ label: m[1].trim(), url: m[2] });
    else if (line.trim()) return { ok: false, message: `Links: write each one as “Label | https://…” (problem: “${line.trim()}”).` };
  }
  const values = {
    name,
    slug,
    editorialRole: str(fd, "role") || null,
    bio: str(fd, "bio") || null,
    expertise: str(fd, "expertise") || null,
    portraitId: Number(fd.get("portraitId")) || null,
    links,
    updatedAt: new Date(),
  };
  try {
    if (id) {
      await db.update(s.authors).set(values).where(eq(s.authors.id, id));
      return { ok: true, message: `Saved ${name}.`, id };
    }
    const [row] = await db.insert(s.authors).values(values).returning({ id: s.authors.id });
    return { ok: true, message: `Added ${name}.`, id: row.id };
  } catch (e) {
    if (isUnique(e)) return { ok: false, message: `Another author already uses the URL name “${slug}”.` };
    throw e;
  }
}

export async function deleteAuthor(id: number): Promise<FormState> {
  const [{ n }] = await db.select({ n: count() }).from(s.articleAuthors).where(eq(s.articleAuthors.authorId, id));
  if (n > 0) return { ok: false, message: `This author is on ${n} article${n === 1 ? "" : "s"}. Move those articles to another author first.` };
  await db.delete(s.authors).where(eq(s.authors.id, id));
  return { ok: true, message: "Author deleted." };
}
