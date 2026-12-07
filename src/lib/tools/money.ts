/**
 * One money formatter for every tool, card and article fact (roadmap F05).
 * Amounts are always whole units of their currency: 165000000 USD is
 * "$165.0M". Nothing upstream may pre-divide by a million or append "M".
 */
export type Money = { amount: number; currency: string };

/** Compact display for estimates: $950K, $165.0M, $1.2B. Unknown → "Unavailable"; zero stays zero. */
export function formatMoneyCompact(value: Money | null | undefined): string {
  if (!value || !Number.isFinite(value.amount)) return "Unavailable";
  const { amount, currency } = value;
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  const symbol = currencySymbol(currency);
  const units: [number, string][] = [
    [1e12, "T"],
    [1e9, "B"],
    [1e6, "M"],
    [1e3, "K"],
  ];
  for (const [size, suffix] of units) {
    if (abs >= size) {
      const scaled = abs / size;
      const digits = suffix === "K" ? 0 : 1;
      return `${sign}${symbol}${scaled.toFixed(digits)}${suffix}`;
    }
  }
  return `${sign}${symbol}${abs.toLocaleString("en-US", { maximumFractionDigits: 2 })}`;
}

/** Full display for calculator results, e.g. "$1,250.50" or "-PKR 3,000.00". */
export function formatMoneyFull(value: Money): string {
  try {
    return new Intl.NumberFormat("en-US", { style: "currency", currency: value.currency, currencyDisplay: "narrowSymbol" }).format(value.amount);
  } catch {
    return `${value.currency} ${value.amount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
}

function currencySymbol(currency: string): string {
  const parts = new Intl.NumberFormat("en-US", { style: "currency", currency, currencyDisplay: "narrowSymbol" }).formatToParts(0);
  const sym = parts.find((p) => p.type === "currency")?.value ?? currency;
  // Codes like "PKR" read better with a space before the number.
  return /^[A-Z]{3}$/.test(sym) ? `${sym} ` : sym;
}

/**
 * Manual calculator: assets minus liabilities in the currency the user chose.
 * The currency only labels the inputs; nothing is converted.
 */
export function netWorth(assets: number, liabilities: number, currency: string): Money | null {
  if (!Number.isFinite(assets) || !Number.isFinite(liabilities) || assets < 0 || liabilities < 0) return null;
  return { amount: Math.round((assets - liabilities) * 100) / 100, currency };
}
