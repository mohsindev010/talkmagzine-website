import type { Metadata } from "next";
import { Barlow_Condensed, Playfair_Display, Inter } from "next/font/google";
import { env } from "@/lib/env";
import "./globals.css";

const display = Barlow_Condensed({ subsets: ["latin"], weight: "900", variable: "--font-display", display: "swap" });
const editorial = Playfair_Display({ subsets: ["latin"], variable: "--font-editorial" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

// Every page reads the CMS at request time.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: { default: "TalkTrend Magazine", template: "%s | TalkTrend Magazine" },
  description: "Celebrity bios, business, technology and trend stories from TalkTrend Magazine.",
  // Only production indexes. Staging and local builds are noindex by default.
  robots: env.ALLOW_INDEXING ? { index: true, follow: true } : { index: false, follow: false },
};

/**
 * The document shell only. The public site's header and footer live in (site)/layout.tsx,
 * and the CMS has its own shell under admin/, so neither leaks into the other.
 */
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${editorial.variable} ${body.variable}`}>
      <body>{children}</body>
    </html>
  );
}
