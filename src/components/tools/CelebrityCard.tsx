import Link from "next/link";
import type { Celebrity } from "@/lib/tools/celebrity";

/** "1989-12-13" → "December 13, 1989" (calendar date, no timezone shift). */
export function formatDay(day: string): string {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`));
}

/**
 * A celebrity's profile facts from the API Ninjas database: shown on the search
 * page when the query names a star. Only facts the database actually has are listed.
 */
export function CelebrityCard({ person, bio }: { person: Celebrity; bio?: { href: string; title: string } | null }) {
  const q = encodeURIComponent(person.name);
  const facts: [string, string][] = [];
  if (person.heightText) facts.push(["Height", person.heightText]);
  if (person.age !== null) facts.push([person.isAlive ? "Age" : "Age at death", `${person.age} years`]);
  if (person.birthday) facts.push(["Born", formatDay(person.birthday)]);
  if (person.death) facts.push(["Died", formatDay(person.death)]);
  if (person.netWorthText) facts.push(["Net worth (est.)", person.wealthTier ? `${person.netWorthText} · ${person.wealthTier}` : person.netWorthText]);
  if (person.nationality) facts.push(["Nationality", person.nationality]);
  if (person.gender) facts.push(["Gender", person.gender]);
  if (person.generation) facts.push(["Generation", person.generation]);
  facts.push(["Status", person.isAlive ? "Living" : "Deceased"]);

  return (
    <section className="celeb-card" aria-labelledby="celeb-card-name">
      <div className="celeb-card-head">
        <span className="celeb-card-kicker">Celebrity profile</span>
        <h2 id="celeb-card-name">{person.name}</h2>
        {person.occupations.length > 0 && <p className="celeb-card-occ">{person.occupations.slice(0, 4).join(" · ")}</p>}
      </div>
      <dl className="celeb-card-facts">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt>{k}</dt>
            <dd>{v}</dd>
          </div>
        ))}
      </dl>
      <div className="celeb-card-links">
        {bio && (
          <Link className="button button-dark" href={bio.href}>
            Read the biography
          </Link>
        )}
        {person.birthday && (
          <Link className="button button-outline" href={`/celebrity-age-calculator/?name=${q}`}>
            Exact age
          </Link>
        )}
        <Link className="button button-outline" href={`/celebrity-net-worth-calculator/?name=${q}`}>
          Net worth profile
        </Link>
      </div>
      <p className="celeb-card-note">
        Source: API Ninjas celebrity database. Net worth figures are estimates. Shoe size and body measurements aren’t available from this source.
      </p>
    </section>
  );
}
