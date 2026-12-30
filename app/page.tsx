"use client";

import Image from "next/image";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@/components/app-shell";
import { LedgerFoot, LedgerTop } from "@/components/ledger-shell";
import { QrCode } from "@/components/qr-code";
import { EMPTY_DETAILS, formatDate, formatTHB, invoiceText as renderInvoiceText, invoiceTotals, isWhtRate, lineTotal, MAX_AMOUNT, parseDraft, toAmount, VAT_RATE, WHT_RATES, type Draft, type Line } from "@/lib/invoice";
import { LOGO_TYPES, parseLogo, readLogo } from "@/lib/logo";
import { isPromptPayId, promptPayPayload } from "@/lib/promptpay";
import { parseLang, TAX_INVOICE_URL, TEXT, type Lang } from "@/lib/text";
import { useStoredState } from "@/lib/use-stored-state";

/** What a first visit starts from, in the page's language. */
function sampleDraft(lang: Lang, issued = ""): Draft {
  const { sampleTo, sampleLines } = TEXT[lang];
  return {
    ...EMPTY_DETAILS,
    number: "INV-001",
    issued,
    from: "Bookchaowalit",
    to: sampleTo,
    lines: [
      { id: "1", desc: sampleLines[0], qty: 5, price: 1500 },
      { id: "2", desc: sampleLines[1], qty: 1, price: 500 },
    ],
    vat: false,
    wht: 0,
  };
}
const INITIAL_DRAFT = sampleDraft("th");

/** True while the sample has not been edited, so changing language may translate it. Anything the user typed stays as typed. */
function isUntouchedSample(draft: Draft, lang: Lang): boolean {
  const normal = (value: Draft) => JSON.stringify(parseDraft(JSON.stringify(value)));
  return normal(draft) === normal(sampleDraft(lang, draft.issued));
}

/** Today on the visitor's own calendar, as YYYY-MM-DD (the value a date input takes). */
function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `line-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

// index: where it sat in the stored list when removed. nextShown / prevShown: the rows shown around it, for focus.
type RemovedEntry = { line: Line; index: number; nextShown?: string; prevShown?: string };
type RemovedBatch = { removals: RemovedEntry[]; viaKeyboard: boolean };
const removedLabel = (removals: RemovedEntry[], t: (typeof TEXT)[Lang]) => (removals.length === 1 ? t.removedOne(removals[0].line.desc || t.untitled) : t.removedMany(removals.length));
/** Put a removed line back at its old index, unless it is already there. */
function putBack(list: Line[], item: Line, index: number): Line[] {
  return list.some((other) => other.id === item.id) ? list : [...list.slice(0, index), item, ...list.slice(index)];
}

/**
 * A number field that keeps what the person typed. The stored amount is rounded and never negative, so feeding it
 * straight back into the input turned a cleared field into "0" and the next digit into "0250": the text is kept here
 * and shown unless it no longer means the stored amount (after Undo or a reload).
 */
function AmountInput({ value, onChange }: { value: number; onChange: (amount: number) => void }) {
  const [text, setText] = useState(String(value));
  const shown = toAmount(text) === value ? text : String(value);
  // On leaving the field it shows the amount that is billed (0.125 becomes 0.13, -4 becomes 0).
  return <input type="number" min="0" step="any" inputMode="decimal" value={shown} onChange={(event) => {
    // A number too large to work with is not taken: the field keeps what it had.
    if (Number(event.target.value) > MAX_AMOUNT) return;
    setText(event.target.value);
    onChange(toAmount(event.target.value));
  }} onBlur={() => setText(String(value))} />;
}

export default function Home() {
  const [draft, setDraft, ready, restored] = useStoredState("invoice-generator-draft-v2", INITIAL_DRAFT, parseDraft);
  // The logo has its own key: if it does not fit in storage, the draft is still saved.
  const [logo, setLogo] = useStoredState<string | null>("invoice-generator-logo-v1", null, parseLogo);
  const [logoError, setLogoError] = useState(false);
  // Counts picks and removals, so an image that finishes decoding late cannot replace a newer choice.
  const logoTurn = useRef(0);
  const [lang, setLang] = useStoredState<Lang>("invoice-generator-lang", "th", parseLang);
  const t = TEXT[lang];
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const [announcement, setAnnouncement] = useState("");
  // Every removal still inside the Undo window: one Undo puts them all back where they were.
  const [removed, setRemovedState] = useState<RemovedBatch | null>(null);
  // The latest batch, so two removals before a re-render still both land in it.
  const removedRef = useRef<RemovedBatch | null>(null);
  const setRemoved = (batch: RemovedBatch | null) => { removedRef.current = batch; setRemovedState(batch); };
  const [toastFocused, setToastFocused] = useState(false);
  const undoRef = useRef<HTMLButtonElement>(null);
  const focusNext = useRef<string[] | null>(null);
  const addRef = useRef<HTMLButtonElement>(null);
  const toastRef = useRef<HTMLDivElement>(null);
  const totals = useMemo(() => invoiceTotals(draft), [draft]);
  const invoiceText = useMemo(() => renderInvoiceText(draft, lang), [draft, lang]);
  const qrPayload = promptPayPayload(draft.promptPay, totals.due);

  // The server always sends Thai; the page's language follows the visitor's choice from here on.
  useEffect(() => {
    document.documentElement.lang = lang;
    document.title = TEXT[lang].pageTitle;
    return () => { document.documentElement.lang = "th"; };
  }, [lang]);

  // Only a new draft (nothing saved in this browser) starts dated today, once, after storage has been read. A saved
  // draft keeps its date, including an empty one the user cleared on purpose.
  const dated = useRef(false);
  useEffect(() => {
    if (!ready || dated.current) return;
    dated.current = true;
    if (!restored) setDraft(sampleDraft(lang, todayIso()));
  }, [ready, restored, lang, setDraft]);
  // A removal made from the keyboard moves focus to Undo (the focused Remove button has just gone).
  useEffect(() => { if (removed?.viaKeyboard) undoRef.current?.focus(); }, [removed]);
  // When the toast closes after Undo or Escape, focus goes back near the removed row once the list has re-rendered:
  // the first of these lines still shown, else Add line.
  useEffect(() => {
    const ids = focusNext.current;
    if (removed || !ids) return;
    focusNext.current = null;
    const rows = [...document.querySelectorAll<HTMLElement>(".iv-line[data-item]")];
    const row = ids.map((id) => rows.find((entry) => entry.dataset.item === id)).find(Boolean);
    (row?.querySelector<HTMLButtonElement>(".as-danger") ?? addRef.current)?.focus();
  }, [removed, draft]);
  // The Undo toast closes 6 s after the latest removal (each removal restarts it), but never while it holds focus.
  useEffect(() => {
    if (!removed || toastFocused) return;
    const timer = window.setTimeout(() => { removedRef.current = null; setRemovedState(null); }, 6000);
    return () => window.clearTimeout(timer);
  }, [removed, toastFocused]);
  const toastShown = removed !== null;
  useLayoutEffect(() => {
    const toast = toastRef.current;
    if (!toastShown || !toast) return;
    const rootStyle = document.documentElement.style;
    rootStyle.setProperty("--as-toast-space", `${toast.offsetHeight + 32}px`);
    return () => { rootStyle.removeProperty("--as-toast-space"); };
  }, [toastShown]);

  const set = (update: Partial<Draft>) => setDraft((current) => ({ ...current, ...update }));
  const switchLang = (next: Lang) => {
    if (isUntouchedSample(draft, lang)) setDraft(sampleDraft(next, draft.issued));
    setLang(next);
    setAnnouncement("");
  };
  const pickLogo = async (input: HTMLInputElement) => {
    const file = input.files?.[0];
    if (!file) return;
    input.value = ""; // so the same file can be picked again after Remove
    const turn = ++logoTurn.current;
    const picked = await readLogo(file);
    if (turn !== logoTurn.current) return;
    setLogoError(picked === null);
    if (picked) setLogo(picked);
    setAnnouncement(picked ? t.logoAdded : t.logoFailed);
  };
  const removeLogo = () => {
    logoTurn.current += 1;
    setLogoError(false);
    setLogo(null);
    setAnnouncement(t.logoRemoved);
    document.getElementById("logo")?.focus();
  };
  const updateLine = (id: string, update: Partial<Line>) => {
    setDraft((current) => ({ ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...update } : line)) }));
  };
  const addLine = () => {
    setDraft((current) => ({ ...current, lines: [...current.lines, { id: createId(), desc: t.newLine, qty: 1, price: 0 }] }));
    setAnnouncement(t.addedLine);
  };
  function removeLine(line: Line, viaKeyboard: boolean) {
    const index = draft.lines.findIndex((item) => item.id === line.id);
    setDraft((current) => ({ ...current, lines: current.lines.filter((item) => item.id !== line.id) }));
    const removal: RemovedEntry = { line, index, nextShown: draft.lines[index + 1]?.id, prevShown: index > 0 ? draft.lines[index - 1].id : undefined };
    const removals = [...(removedRef.current?.removals ?? []), removal];
    setRemoved({ removals, viaKeyboard });
    setAnnouncement(t.undoAvailable(removedLabel(removals, t)));
  }
  function closeToast(focusIds?: string[]) {
    const last = removedRef.current?.removals.at(-1);
    // Dismissed: the row after the removed one, else the one before it.
    focusNext.current = focusIds ?? [last?.nextShown, last?.prevShown].filter((id): id is string => Boolean(id));
    setRemoved(null);
    setToastFocused(false);
  }
  function undo() {
    const removals = removedRef.current?.removals;
    if (!removals?.length) return;
    // Latest removal first, so each index refers to the list as it was just before that removal.
    setDraft((current) => ({ ...current, lines: removals.reduceRight((list, { line, index }) => putBack(list, line, index), current.lines) }));
    const latest = removals[removals.length - 1].line;
    setAnnouncement(removals.length === 1 ? t.restoredOne(latest.desc || t.untitled) : t.restoredMany(removals.length));
    // Undone: back to the restored row the user removed last.
    closeToast([latest.id]);
  }
  const copyInvoice = async () => {
    const ok = await copyText(invoiceText);
    setCopyState(ok ? "copied" : "failed");
    setAnnouncement(ok ? t.copiedLong : t.copyBlockedLong);
    window.setTimeout(() => setCopyState("idle"), 1800);
  };

  return (
    <div className="as">
      <a className="as-skip" href="#main">{t.skip}</a>
      <LedgerTop lang={lang} onLang={switchLang} />

      <main id="main" className="iv-page">
        <div className="as-head iv-head">
          <div>
            <h1>{t.heading}</h1>
            <p>{t.intro}</p>
          </div>
          <a className="iv-summary" href="#invoice">
            <span>{t.totalDue}</span>
            <strong lang="th">{formatTHB(totals.due)}</strong>
            <small>{t.viewInvoice}</small>
          </a>
        </div>

        <div className="iv-layout">
          <div className="iv-form">
            <section className="as-composer" aria-labelledby="parties-title">
              <h2 id="parties-title" className="iv-title">{t.parties}</h2>
              <div className="iv-grid">
                <div className="iv-party">
                  <label className="as-field" htmlFor="from">{t.from}<input id="from" value={draft.from} autoComplete="organization" onChange={(event) => set({ from: event.target.value })} /></label>
                  <label className="as-field" htmlFor="from-address">{t.fromAddress}<textarea id="from-address" value={draft.fromAddress} autoComplete="street-address" onChange={(event) => set({ fromAddress: event.target.value })} /></label>
                  <label className="as-field" htmlFor="from-tax-id">{t.fromTaxId}<input id="from-tax-id" value={draft.fromTaxId} inputMode="numeric" onChange={(event) => set({ fromTaxId: event.target.value })} /></label>
                </div>
                <div className="iv-party">
                  <label className="as-field" htmlFor="to">{t.to}<input id="to" value={draft.to} onChange={(event) => set({ to: event.target.value })} /></label>
                  <label className="as-field" htmlFor="to-address">{t.toAddress}<textarea id="to-address" value={draft.toAddress} onChange={(event) => set({ toAddress: event.target.value })} /></label>
                  <label className="as-field" htmlFor="to-tax-id">{t.toTaxId}<input id="to-tax-id" value={draft.toTaxId} inputMode="numeric" onChange={(event) => set({ toTaxId: event.target.value })} /></label>
                </div>
                {/* The browser shows a date as mm/dd or dd/mm by locale; the hints repeat it the way the invoice does. */}
                <div className="iv-date">
                  <label className="as-field" htmlFor="issued">{t.issued}<input id="issued" type="date" aria-describedby="issued-hint" value={draft.issued} onChange={(event) => set({ issued: event.target.value })} /></label>
                  <small id="issued-hint" className="iv-date-hint">{draft.issued ? <>{t.shownAs} <time dateTime={draft.issued}>{formatDate(draft.issued, lang)}</time></> : t.noIssued}</small>
                </div>
                <div className="iv-date">
                  <label className="as-field" htmlFor="due-date">{t.dueDate}<input id="due-date" type="date" aria-describedby="due-date-hint" value={draft.dueDate} onChange={(event) => set({ dueDate: event.target.value })} /></label>
                  <small id="due-date-hint" className="iv-date-hint">
                    {draft.dueDate ? <>{t.shownAs} <time dateTime={draft.dueDate}>{formatDate(draft.dueDate, lang)}</time></> : t.noDue}
                    {draft.dueDate && draft.dueDate < draft.issued ? <> · {t.dueTooEarly}</> : null}
                  </small>
                </div>
                <label className="as-field" htmlFor="number">{t.number}<input id="number" value={draft.number} onChange={(event) => set({ number: event.target.value })} /></label>
                <div className="iv-date">
                  <label className="as-field" htmlFor="logo">{t.logo}<input id="logo" type="file" accept={LOGO_TYPES.join(",")} aria-describedby="logo-hint" onChange={(event) => { void pickLogo(event.target); }} /></label>
                  <small id="logo-hint" className="iv-date-hint">{logoError ? t.logoFailed : t.logoHint}</small>
                  {logo ? <div><button type="button" className="as-plain as-danger" onClick={removeLogo}>{t.removeLogo}</button></div> : null}
                </div>
              </div>
            </section>

            <section className="as-composer" aria-labelledby="lines-title">
              <h2 id="lines-title" className="iv-title">{t.lines}</h2>
              {draft.lines.length ? (
                <ul className="iv-lines">
                  {draft.lines.map((line, index) => (
                    <li key={line.id} className="iv-line" data-item={line.id}>
                      <label className="as-field iv-desc">{t.item(index + 1)}<input value={line.desc} onChange={(event) => updateLine(line.id, { desc: event.target.value })} /></label>
                      <label className="as-field">{t.qty}<span className="as-sr">{t.forItem(line.desc || t.itemName(index + 1))}</span><AmountInput value={line.qty} onChange={(qty) => updateLine(line.id, { qty })} /></label>
                      <label className="as-field">{t.rate}<span className="as-sr">{t.forItem(line.desc || t.itemName(index + 1))}</span><AmountInput value={line.price} onChange={(price) => updateLine(line.id, { price })} /></label>
                      <div className="iv-line-foot">
                        <span lang="th">{formatTHB(lineTotal(line))}</span>
                        <button type="button" className="as-plain as-danger" aria-label={t.removeItem(line.desc || t.itemName(index + 1))} onClick={(event) => removeLine(line, event.detail === 0)}>{t.remove}</button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="as-empty iv-empty"><strong>{t.noLines}</strong>{t.noLinesHint}</div>
              )}
              <div><button ref={addRef} className="as-plain" type="button" onClick={addLine}><PlusIcon />{t.addLine}</button></div>
            </section>

            <section className="as-composer iv-tax" role="group" aria-labelledby="tax-title">
              <h2 id="tax-title" className="iv-title">{t.tax}</h2>
              <label className="iv-check"><input type="checkbox" checked={draft.vat} onChange={(event) => set({ vat: event.target.checked })} /> {t.addVat(VAT_RATE)}</label>
              <label className="as-field" htmlFor="wht">{t.wht}
                <select id="wht" value={draft.wht} onChange={(event) => { const rate = Number(event.target.value); if (isWhtRate(rate)) set({ wht: rate }); }}>
                  {WHT_RATES.map((rate) => <option key={rate} value={rate}>{rate === 0 ? t.whtNone : t.whtOption(rate)}</option>)}
                </select>
              </label>
            </section>

            <section className="as-composer" aria-labelledby="payment-title">
              <h2 id="payment-title" className="iv-title">{t.payment}</h2>
              <div className="iv-date">
                <label className="as-field" htmlFor="promptpay">{t.promptPay}<input id="promptpay" value={draft.promptPay} inputMode="tel" aria-describedby="promptpay-hint" aria-invalid={draft.promptPay !== "" && !isPromptPayId(draft.promptPay)} onChange={(event) => set({ promptPay: event.target.value })} /></label>
                <small id="promptpay-hint" className="iv-date-hint">{!draft.promptPay ? t.promptPayHint : !isPromptPayId(draft.promptPay) ? t.promptPayInvalid : qrPayload ? t.promptPayReady : t.promptPayNoAmount}</small>
              </div>
              <label className="as-field" htmlFor="notes">{t.notes}<textarea id="notes" value={draft.notes} onChange={(event) => set({ notes: event.target.value })} /></label>
            </section>

            <p className="as-note">{t.limits}</p>
            <a className="as-plain iv-tax-link" href={TAX_INVOICE_URL}>{t.taxInvoiceLink}</a>
          </div>

          <div className="iv-side">
          <aside id="invoice" className="iv-paper" aria-label={t.preview} tabIndex={-1}>
            {logo ? <Image className="iv-logo" src={logo} alt={t.logoAlt} width={240} height={120} loading="eager" unoptimized /> : null}
            <div className="iv-paper-top">
              <strong>{t.invoice}</strong>
              <span>{draft.number || t.draft}{draft.issued ? <> · <time dateTime={draft.issued}>{formatDate(draft.issued, lang)}</time></> : null}</span>
              {draft.dueDate ? <span className="iv-due">{t.dueDate} <time dateTime={draft.dueDate}>{formatDate(draft.dueDate, lang)}</time></span> : null}
            </div>
            <dl className="iv-parties">
              <div>
                <dt>{t.from}</dt>
                <dd>{draft.from || t.noFrom}</dd>
                {draft.fromAddress ? <dd className="iv-detail">{draft.fromAddress}</dd> : null}
                {draft.fromTaxId ? <dd className="iv-detail">{t.taxId} {draft.fromTaxId}</dd> : null}
              </div>
              <div>
                <dt>{t.to}</dt>
                <dd>{draft.to || t.noTo}</dd>
                {draft.toAddress ? <dd className="iv-detail">{draft.toAddress}</dd> : null}
                {draft.toTaxId ? <dd className="iv-detail">{t.taxId} {draft.toTaxId}</dd> : null}
              </div>
            </dl>
            <ul className="iv-paper-lines">
              {draft.lines.map((line) => <li key={line.id}><span>{line.desc || t.untitled} <small>× {line.qty}</small></span><b lang="th">{formatTHB(lineTotal(line))}</b></li>)}
              {draft.lines.length === 0 ? <li className="iv-paper-empty">{t.emptyPaper}</li> : null}
            </ul>
            {draft.vat || draft.wht > 0 ? (
              <dl className="iv-taxes">
                <div><dt>{t.subtotal}</dt><dd lang="th">{formatTHB(totals.subtotal)}</dd></div>
                {draft.vat ? <div><dt>{t.vat(VAT_RATE)}</dt><dd lang="th">{formatTHB(totals.vat)}</dd></div> : null}
                {draft.wht > 0 ? <div><dt>{t.whtLine(draft.wht)}</dt><dd lang="th">−{formatTHB(totals.wht)}</dd></div> : null}
              </dl>
            ) : null}
            <div className="iv-total"><span>{t.totalDue}</span><strong lang="th">{formatTHB(totals.due)}</strong></div>
            {qrPayload ? (
              <div className="iv-pay">
                <QrCode value={qrPayload} label={t.qrLabel(formatTHB(totals.due))} />
                <p><strong>{t.scanToPay}</strong><span>{draft.promptPay}</span><span lang="th">{formatTHB(totals.due)}</span></p>
              </div>
            ) : null}
            {draft.notes ? <div className="iv-notes"><strong>{t.notes}</strong><p>{draft.notes}</p></div> : null}
            <p className="iv-paper-note">{t.notTaxInvoice}</p>
          </aside>
            {/* Copy and print sit with the invoice they act on, not under the form. */}
            <div className="iv-actions" role="group" aria-label={t.actions}>
              <button className="as-button" type="button" onClick={copyInvoice}>{copyState === "copied" ? t.copied : copyState === "failed" ? t.copyBlocked : t.copy}</button>
              <button className="as-plain" type="button" onClick={() => window.print()}>{t.print}</button>
            </div>
          </div>
        </div>
      </main>

      <p className="as-sr" role="status" aria-live="polite">{announcement}</p>
      {removed ? (
        <div
          ref={toastRef}
          className="as-toast"
          role="group"
          aria-label={t.undoGroup}
          onFocus={() => setToastFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setToastFocused(false); }}
          onKeyDown={(event) => { if (event.key === "Escape") closeToast(); }}
        >
          <span>{removedLabel(removed.removals, t)}</span>
          <button ref={undoRef} type="button" className="as-plain" onClick={undo} aria-label={t.undoRemove(removed.removals.length)}>{t.undo}</button>
        </div>
      ) : null}

      <LedgerFoot lang={lang} source="https://github.com/bookchaowalit-website/commerce-invoice-generator-web" />
    </div>
  );
}
