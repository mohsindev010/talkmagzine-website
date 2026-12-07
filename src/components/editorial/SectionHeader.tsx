import Link from "next/link";

export function SectionHeader({
  id,
  title,
  href,
  linkLabel,
}: {
  id: string;
  title: string;
  href?: string;
  linkLabel?: string;
}) {
  return (
    <div className="section-head">
      <h2 id={id} className="section-head__title">
        {title}
      </h2>
      {href && (
        <Link href={href} className="section-head__link">
          {linkLabel ?? "View all"}
          <span aria-hidden="true"> →</span>
        </Link>
      )}
    </div>
  );
}
