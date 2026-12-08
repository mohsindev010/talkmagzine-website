/**
 * Converts between UTC instants and the "YYYY-MM-DDTHH:mm" value of a datetime-local input
 * shown in the editorial time zone (site setting), so editors schedule in local time.
 */
function parts(date: Date, timeZone: string) {
  const f = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const o = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  return { y: +o.year, m: +o.month, d: +o.day, h: +o.hour, min: +o.minute, s: +o.second };
}

export function toZonedInput(date: Date | null | undefined, timeZone: string): string {
  if (!date) return "";
  const p = parts(date, timeZone);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${p.y}-${pad(p.m)}-${pad(p.d)}T${pad(p.h)}:${pad(p.min)}`;
}

export function fromZonedInput(value: string, timeZone: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const wanted = Date.UTC(y, mo - 1, d, h, mi);
  // Guess, then correct by the zone's offset at that instant (twice handles DST edges).
  let t = wanted;
  for (let i = 0; i < 2; i++) {
    const p = parts(new Date(t), timeZone);
    const shown = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min);
    t += wanted - shown;
  }
  return new Date(t);
}
