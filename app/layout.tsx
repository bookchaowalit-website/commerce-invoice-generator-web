import type { Metadata } from "next";
import { IBM_Plex_Mono, IBM_Plex_Sans, Noto_Sans_Thai } from "next/font/google";
import { SITE_URL, SOCIAL_CARD } from "@/lib/site";
import "./globals.css";

// Stationery ledger (DESIGN.md): IBM Plex Sans for text, Plex Mono for amounts and numbers. The THB sign and
// Thai text come from self-hosted Noto Sans Thai (the design floor's Thai face), never a system fallback.
// The font variables sit on <html>: the App shell tokens live on :root and read them from there.
const plexSans = IBM_Plex_Sans({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500", "600", "700"], display: "swap" });
const plexMono = IBM_Plex_Mono({ variable: "--font-plex-mono", subsets: ["latin"], weight: ["400", "500", "600"], display: "swap" });
const notoSansThai = Noto_Sans_Thai({ variable: "--font-thai", subsets: ["thai", "latin"], display: "swap" });

export const metadata: Metadata = {
  title: "Ledger | THB invoice draft | Bookchaowalit",
  description: "Build and review a local THB invoice draft in the browser: parties, line items, optional VAT and withholding tax, copy or print.",
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  authors: [{ name: "Bookchaowalit", url: "https://bookchaowalit.com" }],
  openGraph: { type: "website", url: "/", siteName: "Bookchaowalit", title: "Ledger | THB invoice draft", description: "A local THB invoice draft desk. Drafts are saved only in this browser.", ...SOCIAL_CARD.openGraph },
  twitter: SOCIAL_CARD.twitter,
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en" className={`${plexSans.variable} ${plexMono.variable} ${notoSansThai.variable}`}><body>{children}</body></html>;
}
