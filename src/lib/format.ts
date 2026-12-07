/** Formats a stored UTC instant as a calendar date in the editorial timezone. */
export function formatDate(d: Date, timeZone = "Asia/Karachi"): string {
  return new Intl.DateTimeFormat("en-US", { year: "numeric", month: "long", day: "numeric", timeZone }).format(d);
}

export function isoDate(d: Date): string {
  return d.toISOString();
}
