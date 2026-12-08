import type { Faq } from "@/db/schema";

/**
 * FAQ paste format, as in the editor:
 *   Question on its own line
 *   Answer underneath (one or more lines)
 *   <blank line>
 *   Next question…
 * "Q:" / "A:" (or "Question:" / "Answer:") prefixes and "1." numbering are removed.
 */
export type FaqParse = { faqs: Faq[]; problems: string[] };

const Q_PREFIX = /^\s*(?:\d+[.)]\s*)?(?:q(?:uestion)?\s*[:.-]\s*)?/i;
const A_PREFIX = /^\s*a(?:nswer)?\s*[:.-]\s*/i;

export function parseFaqText(text: string): FaqParse {
  const faqs: Faq[] = [];
  const problems: string[] = [];
  const blocks = text
    .replace(/\r\n?/g, "\n")
    .split(/\n[ \t]*\n/)
    .map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean))
    .filter((b) => b.length > 0);

  blocks.forEach((lines, i) => {
    const q = lines[0].replace(Q_PREFIX, "").trim();
    const a = lines
      .slice(1)
      .map((l, j) => (j === 0 ? l.replace(A_PREFIX, "") : l))
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    if (!q) problems.push(`Entry ${i + 1} has no question.`);
    else if (!a) problems.push(`“${q.slice(0, 60)}” has no answer underneath it.`);
    else faqs.push({ q, a });
  });
  return { faqs, problems };
}

export function faqsToText(faqs: Faq[]): string {
  return faqs.map((f) => `${f.q}\n${f.a}`).join("\n\n");
}

export function faqJsonLd(faqs: Faq[]) {
  if (!faqs.length) return null;
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a },
    })),
  };
}
