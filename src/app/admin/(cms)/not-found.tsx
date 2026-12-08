import Link from "next/link";

/** Inside the CMS shell: an item that was deleted, or a mistyped CMS address. */
export default function CmsNotFound() {
  return (
    <section className="cms-panel" style={{ maxWidth: "36rem" }}>
      <h1>Not found</h1>
      <p className="cms-hint" style={{ margin: "0.5rem 0 1rem" }}>
        This item doesn&apos;t exist. It may have been deleted.
      </p>
      <Link className="cms-btn" href="/admin/">
        Back to the overview
      </Link>
    </section>
  );
}
