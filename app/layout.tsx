import type { Metadata } from "next";
import { plexSans, plexMono, notoSansThai, preloadFonts } from "./fonts";
import { SITE_URL, SOCIAL_CARD } from "@/lib/site";
import "./globals.css";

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
  preloadFonts(plexSans, plexMono, notoSansThai);
  return <html lang="en" className={`${plexSans.variable} ${plexMono.variable} ${notoSansThai.variable}`}><body>{children}</body></html>;
}
