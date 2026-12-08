"use client";

import { calculateAge, todayIn } from "@/lib/tools/age";
import type { Celebrity } from "@/lib/tools/celebrity";

const fmtDay = (iso: string) => new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));

/**
 * Every fact the celebrity database has for one star, with their occupation tags.
 * Shown under the result on both celebrity tools, so each page gives the full profile.
 */
export function CelebrityDetails({ person }: { person: Celebrity }) {
  const exact = person.birthday ? calculateAge(person.birthday, person.death ?? todayIn(), { leapDay: "feb28" }) : null;
  const ageText = exact?.ok ? `${exact.value.years} years, ${exact.value.months} months & ${exact.value.days} days` : person.age !== null ? `${person.age} years` : null;
  const rows: [string, string | null][] = [
    ["Full name", person.name],
    [person.isAlive ? "Age" : "Age at death", ageText],
    ["Date of birth", person.birthday ? fmtDay(person.birthday) : null],
    ["Date of death", person.death ? fmtDay(person.death) : null],
    ["Height", person.heightText],
    ["Net worth (est.)", person.netWorthText],
    ["Wealth tier", person.wealthTier],
    ["Nationality", person.nationality],
    ["Gender", person.gender],
    ["Generation", person.generation],
    ["Status", person.isAlive ? "Living" : "Deceased"],
  ];
  return (
    <section className="ct-details" aria-label={`${person.name}: celebrity details`}>
      <p className="ct-label">Celebrity Details</p>
      {person.occupations.length > 0 && (
        <ul className="ct-tags" aria-label="Known for">
          {person.occupations.map((o) => (
            <li key={o}>{o}</li>
          ))}
        </ul>
      )}
      <dl className="ct-facts ct-facts-full">
        {rows
          .filter((r): r is [string, string] => !!r[1])
          .map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
      </dl>
      <p className="ct-note">Source: API Ninjas celebrity database. Net worth figures are estimates.</p>
    </section>
  );
}
