import Link from "next/link";

export function TopicTiles({ topics }: { topics: { slug: string; name: string; count: number }[] }) {
  if (!topics.length) return null;
  return (
    <section className="section wrap" aria-labelledby="topics-heading">
      <div className="section-head">
        <h2 id="topics-heading" className="section-head__title">
          Explore topics
        </h2>
      </div>
      <ul className="topics">
        {topics.map((t) => (
          <li key={t.slug}>
            <Link href={`/category/${t.slug}/`} className="topic">
              <span className="topic__name">{t.name}</span>
              <span className="topic__count">
                {t.count} {t.count === 1 ? "story" : "stories"}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
