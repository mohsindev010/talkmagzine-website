import { permanentRedirect } from "next/navigation";

/**
 * The word finder lives in the toolkit on /tools/. This address (checked in the 2026-12-09 audit)
 * sends readers straight to it, with the word finder open.
 */
export default function WordFinderPage() {
  permanentRedirect("/tools/?tool=words#tools");
}
