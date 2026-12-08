"use client";

import { useState } from "react";
import { birthdayInYear, calculateAge, formatCalendarDate, parseDate, todayIn } from "@/lib/tools/age";
import { generationOf, type Celebrity } from "@/lib/tools/celebrity";
import { CelebrityDetails } from "./CelebrityDetails";
import { CelebritySearch, ResultActions } from "./CelebritySearch";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const MILESTONES = [18, 21, 25, 30, 40, 50, 60];
const LIFE_EXPECTANCY = 80; // the original tool's "avg. life"
const fmtDay = (iso: string) => new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }).format(new Date(`${iso}T00:00:00Z`));
const num = (n: number) => n.toLocaleString("en-US");

type Result = {
  name: string;
  birth: string;
  death: string | null;
  years: number;
  months: number;
  days: number;
  totalDays: number;
  daysToBirthday: number;
  nextBirthday: string;
  aliveToday: number | null; // deceased: age if alive today
  generation: string;
  milestones: { age: number; date: string; past: boolean }[];
};

function compute(name: string, birth: string, death: string | null): Result | string {
  const today = todayIn();
  const until = death ?? today;
  const r = calculateAge(birth, until, { leapDay: "feb28" });
  if (!r.ok) return r.error === "birth-after-reference" ? "Date of birth cannot be in the future." : "Please select a complete date of birth (day, month, and year).";
  const b = parseDate(birth)!;
  const nowAge = death ? calculateAge(birth, today, { leapDay: "feb28" }) : null;
  const toBirthday = calculateAge(birth, today, { leapDay: "feb28" });
  return {
    name,
    birth,
    death,
    ...r.value,
    daysToBirthday: toBirthday.ok ? toBirthday.value.daysUntilNextBirthday : r.value.daysUntilNextBirthday,
    nextBirthday: toBirthday.ok ? toBirthday.value.nextBirthday : r.value.nextBirthday,
    aliveToday: nowAge?.ok ? nowAge.value.years : null,
    generation: generationOf(b.y),
    milestones: MILESTONES.map((age) => {
      const date = formatCalendarDate(birthdayInYear(b, b.y + age, "feb28"));
      return { age, date, past: date <= today };
    }).filter((m) => !death || m.date <= death),
  };
}

/** The celebrity age calculator: look a star up, or enter a date of birth. */
export function CelebrityAgeTool() {
  const [d, setD] = useState("");
  const [m, setM] = useState("");
  const [y, setY] = useState("");
  const [person, setPerson] = useState<Celebrity | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);
  const thisYear = Number(todayIn().slice(0, 4));
  const years = Array.from({ length: thisYear - 1899 }, (_, i) => thisYear - i);

  const run = (name: string, birth: string, death: string | null) => {
    const r = compute(name, birth, death);
    if (typeof r === "string") {
      setError(r);
      setResult(null);
    } else {
      setError(null);
      setResult(r);
    }
  };

  const pick = (c: Celebrity) => {
    setPerson(c);
    if (!c.birthday) {
      setResult(null);
      setError(`The database has no date of birth for ${c.name}. Enter it manually below.`);
      return;
    }
    const [yy, mm, dd] = c.birthday.split("-");
    setY(String(Number(yy)));
    setM(String(Number(mm)));
    setD(String(Number(dd)));
    run(c.name, c.birthday, c.death);
  };

  const calculate = () => {
    if (!d || !m || !y) return setError("Please select a complete date of birth (day, month, and year).");
    const birth = `${y.padStart(4, "0")}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    if (!parseDate(birth)) return setError("That date doesn’t exist. Check the day and month.");
    // A typed date that differs from the looked-up star is a new, unnamed person.
    const same = person?.birthday === birth;
    run(same ? person!.name : "", birth, same ? person!.death : null);
  };

  const r = result;
  const copyText = r
    ? `${r.name ? `${r.name} · ` : ""}${r.death ? "Age at death" : "Age"}: ${r.years} years, ${r.months} months & ${r.days} days · Born: ${fmtDay(r.birth)}${r.death ? ` · Died: ${fmtDay(r.death)}` : ""} · Generation: ${r.generation} | TalkTrend Magazine`
    : "";
  const showDetails = !!(r && person && r.name === person.name);
  const lifePct = r ? Math.min(Math.round((r.years / LIFE_EXPECTANCY) * 100), 100) : 0;

  return (
    <div className={`ct-tool ct-tool-age${showDetails ? " has-details" : ""}`}>
      <div className="ct-inputs">
        <CelebritySearch id="cac-celeb-search" buttonLabel="LOOK UP" onPick={pick} />
        <p className="ct-divider">— Or Enter a Date of Birth Manually —</p>
        <div className="ct-dob">
          <label>
            <span className="ct-label">Day</span>
            <select value={d} onChange={(e) => setD(e.target.value)} aria-label="Day of birth">
              <option value="">DD</option>
              {Array.from({ length: 31 }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="ct-label">Month</span>
            <select value={m} onChange={(e) => setM(e.target.value)} aria-label="Month of birth">
              <option value="">MM</option>
              {MONTHS.map((name, i) => (
                <option key={name} value={i + 1}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="ct-label">Year</span>
            <select value={y} onChange={(e) => setY(e.target.value)} aria-label="Year of birth">
              <option value="">YYYY</option>
              {years.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </label>
        </div>
        <button type="button" className="button button-dark ct-go" onClick={calculate}>
          CALCULATE AGE
        </button>
        {error && (
          <p className="ct-error" role="alert">
            {error}
          </p>
        )}
      </div>

      <div className="ct-result" aria-live="polite">
        {!r ? (
          <p className="ct-empty">🎂 Enter a date of birth above to see the full age breakdown</p>
        ) : (
          <>
            {r.name && <p className="ct-result-name">{r.name.toUpperCase()}</p>}
            <p className="ct-result-label">{r.death ? "Age at Death" : "Current Age"}</p>
            <p className="ct-big">{r.years}</p>
            <p className="ct-exact">
              {r.years} years, {r.months} months &amp; {r.days} days {r.death ? "at death" : "old"}
            </p>
            {r.death && r.aliveToday !== null && <p className="ct-sub">Would be {r.aliveToday} years old today if still living · Died {fmtDay(r.death)}</p>}
            <span className="ct-tag">{r.generation}</span>
            <div className="ct-cells">
              <div>
                <span>Total Days</span>
                <strong>{num(r.totalDays)}</strong>
              </div>
              <div>
                <span>Total Weeks</span>
                <strong>{num(Math.floor(r.totalDays / 7))}</strong>
              </div>
              <div>
                <span>{r.death ? "Born" : "Days to Birthday"}</span>
                <strong>{r.death ? fmtDay(r.birth) : r.daysToBirthday === 0 ? "Today! 🎉" : r.daysToBirthday}</strong>
              </div>
            </div>
            {!r.death && (
              <div className="ct-progress">
                <div className="ct-progress-head">
                  <span>Life Progress</span>
                  <span>{lifePct}% of avg. life</span>
                </div>
                <div className="ct-bar" role="progressbar" aria-valuenow={lifePct} aria-valuemin={0} aria-valuemax={100} aria-label="Life progress">
                  <span style={{ width: `${lifePct}%` }} />
                </div>
              </div>
            )}
            <dl className="ct-facts">
              <div>
                <dt>Hours Lived</dt>
                <dd>{num(r.totalDays * 24)}</dd>
              </div>
              {!r.death && (
                <div>
                  <dt>Next Birthday</dt>
                  <dd>{r.daysToBirthday === 0 ? "Today" : `In ${r.daysToBirthday} days`}</dd>
                </div>
              )}
              <div>
                <dt>Born in Era</dt>
                <dd>{Math.floor(Number(r.birth.slice(0, 4)) / 10) * 10}s</dd>
              </div>
              <div>
                <dt>Generation</dt>
                <dd>{r.generation}</dd>
              </div>
            </dl>
            {r.milestones.length > 0 && (
              <div className="ct-milestones">
                <p className="ct-label">Life Milestone Timeline</p>
                <ol>
                  {r.milestones.map((ms) => (
                    <li key={ms.age} data-past={ms.past ? "" : undefined}>
                      <strong>{ms.age}</strong>
                      <span>{fmtDay(ms.date)}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}
            <ResultActions text={copyText} title="Celebrity Age Calculator" />
          </>
        )}
      </div>
      {/* Under the inputs, beside the long result on wide screens (see .ct-tool-age). */}
      {showDetails && person && <CelebrityDetails person={person} />}
    </div>
  );
}
