import { preload } from "react-dom";
import "./fonts.css";

// The font files are in public/fonts, their CSS in fonts.css. The classes set the --font-* variables.
// Stationery ledger (DESIGN.md): IBM Plex Sans for text, Plex Mono for amounts and numbers. The THB sign and
// Thai text come from self-hosted Noto Sans Thai (the design floor's Thai face), never a system fallback.
// The font variables sit on <html>: the App shell tokens live on :root and read them from there.
export const plexSans = {
  variable: "ff-plex",
  preload: ["/fonts/ibm-plex-sans-latin.056e4e24.woff2"],
};

export const plexMono = {
  variable: "ff-plex-mono",
  preload: [
    "/fonts/ibm-plex-mono-400-latin.52de7009.woff2",
    "/fonts/ibm-plex-mono-500-latin.f17f5194.woff2",
    "/fonts/ibm-plex-mono-600-latin.5b771639.woff2",
  ],
};

export const notoSansThai = {
  variable: "ff-thai",
  preload: [
    "/fonts/noto-sans-thai-latin.65739977.woff2",
    "/fonts/noto-sans-thai-thai.0558c764.woff2",
  ],
};

/** Asks for the main files before the CSS is read. Call it in the layout with the fonts the page uses. */
export function preloadFonts(...fonts: { readonly preload: readonly string[] }[]) {
  for (const href of fonts.flatMap((font) => font.preload)) {
    preload(href, { as: "font", type: "font/woff2", crossOrigin: "anonymous" });
  }
}
