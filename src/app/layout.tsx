import type { Metadata } from "next";
import { Barlow_Condensed, Playfair_Display, Inter } from "next/font/google";
import { env } from "@/lib/env";
import { Header } from "@/components/editorial/Header";
import { Footer } from "@/components/editorial/Footer";
import { Toaster } from "@/components/reader/Toaster";
import "./globals.css";

const display = Barlow_Condensed({ subsets: ["latin"], weight: "900", variable: "--font-display", display: "swap" });
const editorial = Playfair_Display({ subsets: ["latin"], variable: "--font-editorial" });
const body = Inter({ subsets: ["latin"], variable: "--font-body" });

// Header and footer read the CMS (navigation, recent stories), so every page renders per request.
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  metadataBase: new URL(env.SITE_URL),
  title: { default: "TalkTrend Magazine", template: "%s | TalkTrend Magazine" },
  description: "Celebrity bios, business, technology and trend stories from TalkTrend Magazine.",
  // Only production indexes. Staging and local builds are noindex by default.
  robots: env.ALLOW_INDEXING ? { index: true, follow: true } : { index: false, follow: false },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${display.variable} ${editorial.variable} ${body.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        <Header />
        <main id="main" tabIndex={-1}>
          {children}
        </main>
        <Footer />
        <Toaster />
      </body>
    </html>
  );
}
