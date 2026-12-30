import type { Metadata } from "next";
import { plexSans, plexMono, notoSansThai, preloadFonts } from "./fonts";
import { SITE_URL, SOCIAL_CARD } from "@/lib/site";
import { TEXT } from "@/lib/text";
import "./globals.css";

export const metadata: Metadata = {
  title: TEXT.th.pageTitle,
  description: "ทำใบแจ้งหนี้เงินบาทฟรีในเบราว์เซอร์ ใส่ที่อยู่ เลขผู้เสียภาษี วันครบกำหนด โลโก้ VAT หัก ณ ที่จ่าย และ QR พร้อมเพย์ แล้วพิมพ์หรือบันทึก PDF ไม่ใช่ใบกำกับภาษี",
  metadataBase: new URL(SITE_URL),
  alternates: { canonical: "/" },
  authors: [{ name: "Bookchaowalit", url: "https://bookchaowalit.com" }],
  openGraph: { type: "website", url: "/", siteName: "Bookchaowalit", locale: "th_TH", title: "ทำใบแจ้งหนี้ฟรี | Ledger", description: "ร่างใบแจ้งหนี้เงินบาท เก็บในเบราว์เซอร์ของคุณเท่านั้น ไม่ใช่ใบกำกับภาษี", ...SOCIAL_CARD.openGraph },
  twitter: SOCIAL_CARD.twitter,
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  preloadFonts(plexSans, plexMono, notoSansThai);
  return <html lang="th" className={`${plexSans.variable} ${plexMono.variable} ${notoSansThai.variable}`}><body>{children}</body></html>;
}
