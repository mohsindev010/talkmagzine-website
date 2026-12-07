import Link from "next/link";

const TOOLS = [
  {
    href: "/celebrity-age-calculator/",
    title: "Celebrity age calculator",
    text: "Look up a celebrity's age, or work out any age from a birth date.",
  },
  {
    href: "/celebrity-net-worth-calculator/",
    title: "Celebrity net worth",
    text: "Sourced net-worth estimates, with the source and date shown.",
  },
  {
    href: "/tools/word-finder/",
    title: "5-letter word finder",
    text: "Find words by pattern, included letters and excluded letters.",
  },
];

export function ToolStrip() {
  return (
    <section className="tool-strip" aria-labelledby="tools-heading">
      <div className="wrap">
        <div className="tool-strip__head">
          <h2 id="tools-heading" className="tool-strip__title">
            Free tools
          </h2>
          <Link href="/tools/" className="section-head__link section-head__link--on-dark">
            All tools<span aria-hidden="true"> →</span>
          </Link>
        </div>
        <ul className="tool-strip__list">
          {TOOLS.map((t) => (
            <li key={t.href}>
              <Link href={t.href} className="tool-tile">
                <span className="tool-tile__title">{t.title}</span>
                <span className="tool-tile__text">{t.text}</span>
                <span className="tool-tile__cta" aria-hidden="true">
                  Open →
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
