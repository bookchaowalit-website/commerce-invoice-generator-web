import { TEXT, type Lang } from "@/lib/text";

/** The App shell's top bar and footer in the page's language (components/app-shell.tsx stays the shared English copy). */
export function LedgerTop({ lang, onLang }: { lang: Lang; onLang?: (lang: Lang) => void }) {
  const t = TEXT[lang];
  const other = lang === "th" ? "en" : "th";
  return (
    <header className="as-top">
      <div className="as-brand">Ledger<small>{t.tagline}</small></div>
      <nav aria-label={t.site}>
        <a href="https://bookchaowalit.com/">Bookchaowalit</a>
        {/* Named in the language it switches to, so its reader can find it. */}
        {onLang ? <button type="button" className="as-plain" lang={other} onClick={() => onLang(other)}>{other === "th" ? "ไทย" : "English"}</button> : null}
      </nav>
    </header>
  );
}

export function LedgerFoot({ lang, source }: { lang: Lang; source: string }) {
  const t = TEXT[lang];
  return (
    <footer className="as-foot">
      <a href="https://bookchaowalit.com/">{t.moreProjects}</a>
      <a href={source}>{t.source}</a>
      <a href="https://bookchaowalit.com/privacy">{t.privacy}</a>
      <a href="https://monitor.bookchaowalit.com/">{t.status}</a>
    </footer>
  );
}
