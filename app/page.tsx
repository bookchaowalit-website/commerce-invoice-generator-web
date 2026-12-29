"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AppFoot, AppTop, PlusIcon } from "@/components/app-shell";
import { formatIssueDate, formatTHB, invoiceText as renderInvoiceText, invoiceTotals, isWhtRate, lineTotal, MAX_AMOUNT, parseDraft, toAmount, VAT_RATE, WHT_RATES, type Draft, type Line } from "@/lib/invoice";
import { useStoredState } from "@/lib/use-stored-state";

const INITIAL_DRAFT: Draft = {
  number: "INV-001",
  issued: "",
  from: "Bookchaowalit",
  to: "Client Co.",
  lines: [
    { id: "1", desc: "Consulting", qty: 5, price: 1500 },
    { id: "2", desc: "Hosting", qty: 1, price: 500 },
  ],
  vat: false,
  wht: 0,
};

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
const removedLabel = (removals: RemovedEntry[]) => (removals.length === 1 ? `Removed “${removals[0].line.desc || "Untitled line"}”` : `Removed ${removals.length} lines`);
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
  const invoiceText = useMemo(() => renderInvoiceText(draft), [draft]);

  // Only a new draft (nothing saved in this browser) starts dated today, once, after storage has been read. A saved
  // draft keeps its date, including an empty one the user cleared on purpose.
  const dated = useRef(false);
  useEffect(() => {
    if (!ready || dated.current) return;
    dated.current = true;
    if (!restored) setDraft((current) => (current.issued ? current : { ...current, issued: todayIso() }));
  }, [ready, restored, setDraft]);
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
  const updateLine = (id: string, update: Partial<Line>) => {
    setDraft((current) => ({ ...current, lines: current.lines.map((line) => (line.id === id ? { ...line, ...update } : line)) }));
  };
  const addLine = () => {
    setDraft((current) => ({ ...current, lines: [...current.lines, { id: createId(), desc: "New line", qty: 1, price: 0 }] }));
    setAnnouncement("Added a line.");
  };
  function removeLine(line: Line, viaKeyboard: boolean) {
    const index = draft.lines.findIndex((item) => item.id === line.id);
    setDraft((current) => ({ ...current, lines: current.lines.filter((item) => item.id !== line.id) }));
    const removal: RemovedEntry = { line, index, nextShown: draft.lines[index + 1]?.id, prevShown: index > 0 ? draft.lines[index - 1].id : undefined };
    const removals = [...(removedRef.current?.removals ?? []), removal];
    setRemoved({ removals, viaKeyboard });
    setAnnouncement(removals.length === 1 ? `Removed “${line.desc || "Untitled line"}”. Undo is available for a few seconds.` : `Removed ${removals.length} lines. Undo is available for a few seconds.`);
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
    setAnnouncement(removals.length === 1 ? `Restored “${latest.desc || "Untitled line"}”.` : `Restored ${removals.length} lines.`);
    // Undone: back to the restored row the user removed last.
    closeToast([latest.id]);
  }
  const copyInvoice = async () => {
    const ok = await copyText(invoiceText);
    setCopyState(ok ? "copied" : "failed");
    setAnnouncement(ok ? "Invoice text copied to the clipboard." : "The browser blocked clipboard access.");
    window.setTimeout(() => setCopyState("idle"), 1800);
  };

  return (
    <div className="as">
      <a className="as-skip" href="#main">Skip to content</a>
      <AppTop name="Ledger" tagline="THB invoice draft" />

      <main id="main" className="iv-page">
        <div className="as-head iv-head">
          <div>
            <h1>Make the paper add up.</h1>
            <p>Fill in the parties and line items; the invoice preview updates as you type. Saved in this browser only.</p>
          </div>
          <a className="iv-summary" href="#invoice">
            <span>Total due</span>
            <strong lang="th">{formatTHB(totals.due)}</strong>
            <small>View invoice</small>
          </a>
        </div>

        <div className="iv-layout">
          <div className="iv-form">
            <section className="as-composer" aria-labelledby="parties-title">
              <h2 id="parties-title" className="iv-title">Parties and date</h2>
              <div className="iv-grid">
                <label className="as-field" htmlFor="from">From<input id="from" value={draft.from} autoComplete="organization" onChange={(event) => set({ from: event.target.value })} /></label>
                <label className="as-field" htmlFor="to">Bill to<input id="to" value={draft.to} onChange={(event) => set({ to: event.target.value })} /></label>
                <label className="as-field" htmlFor="number">Invoice no.<input id="number" value={draft.number} onChange={(event) => set({ number: event.target.value })} /></label>
                <div className="iv-date">
                  <label className="as-field" htmlFor="issued">Issue date<input id="issued" type="date" aria-describedby="issued-hint" value={draft.issued} onChange={(event) => set({ issued: event.target.value })} /></label>
                  {/* The browser shows the date as mm/dd or dd/mm by locale; this repeats it the way the invoice does. */}
                  <small id="issued-hint" className="iv-date-hint">{draft.issued ? <>Shown on the invoice as <time dateTime={draft.issued}>{formatIssueDate(draft.issued)}</time></> : "No date on the invoice yet"}</small>
                </div>
              </div>
            </section>

            <section className="as-composer" aria-labelledby="lines-title">
              <h2 id="lines-title" className="iv-title">Line items</h2>
              {draft.lines.length ? (
                <ul className="iv-lines">
                  {draft.lines.map((line, index) => (
                    <li key={line.id} className="iv-line" data-item={line.id}>
                      <label className="as-field iv-desc">Item {index + 1}<input value={line.desc} onChange={(event) => updateLine(line.id, { desc: event.target.value })} /></label>
                      <label className="as-field">Qty<span className="as-sr"> for {line.desc || `item ${index + 1}`}</span><AmountInput value={line.qty} onChange={(qty) => updateLine(line.id, { qty })} /></label>
                      <label className="as-field">Rate (THB)<span className="as-sr"> for {line.desc || `item ${index + 1}`}</span><AmountInput value={line.price} onChange={(price) => updateLine(line.id, { price })} /></label>
                      <div className="iv-line-foot">
                        <span lang="th">{formatTHB(lineTotal(line))}</span>
                        <button type="button" className="as-plain as-danger" aria-label={`Remove ${line.desc || `item ${index + 1}`}`} onClick={(event) => removeLine(line, event.detail === 0)}>Remove</button>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : (
                <div className="as-empty iv-empty"><strong>No line items</strong>Press Add line to bill for the first piece of work.</div>
              )}
              <div><button ref={addRef} className="as-plain" type="button" onClick={addLine}><PlusIcon />Add line</button></div>
            </section>

            <section className="as-composer iv-tax" role="group" aria-labelledby="tax-title">
              <h2 id="tax-title" className="iv-title">Tax</h2>
              <label className="iv-check"><input type="checkbox" checked={draft.vat} onChange={(event) => set({ vat: event.target.checked })} /> Add VAT {VAT_RATE}%</label>
              <label className="as-field" htmlFor="wht">Withholding tax
                <select id="wht" value={draft.wht} onChange={(event) => { const rate = Number(event.target.value); if (isWhtRate(rate)) set({ wht: rate }); }}>
                  {WHT_RATES.map((rate) => <option key={rate} value={rate}>{rate === 0 ? "None" : `${rate}% of subtotal`}</option>)}
                </select>
              </label>
            </section>

            <p className="as-note">A local preview, not a tax filing system or shared accounting service. VAT and withholding lines are arithmetic aids; they do not make this a Thai tax invoice.</p>
          </div>

          <div className="iv-side">
          <aside id="invoice" className="iv-paper" aria-label="Invoice preview" tabIndex={-1}>
            <div className="iv-paper-top">
              <strong>Invoice</strong>
              <span>{draft.number || "Draft"}{draft.issued ? <> · <time dateTime={draft.issued}>{formatIssueDate(draft.issued)}</time></> : null}</span>
            </div>
            <dl className="iv-parties">
              <div><dt>From</dt><dd>{draft.from || "Unnamed sender"}</dd></div>
              <div><dt>Bill to</dt><dd>{draft.to || "Unnamed client"}</dd></div>
            </dl>
            <ul className="iv-paper-lines">
              {draft.lines.map((line) => <li key={line.id}><span>{line.desc || "Untitled line"} <small>× {line.qty}</small></span><b lang="th">{formatTHB(lineTotal(line))}</b></li>)}
              {draft.lines.length === 0 ? <li className="iv-paper-empty">Add a line to begin.</li> : null}
            </ul>
            {draft.vat || draft.wht > 0 ? (
              <dl className="iv-taxes">
                <div><dt>Subtotal</dt><dd lang="th">{formatTHB(totals.subtotal)}</dd></div>
                {draft.vat ? <div><dt>VAT {VAT_RATE}%</dt><dd lang="th">{formatTHB(totals.vat)}</dd></div> : null}
                {draft.wht > 0 ? <div><dt>Withholding tax {draft.wht}%</dt><dd lang="th">−{formatTHB(totals.wht)}</dd></div> : null}
              </dl>
            ) : null}
            <div className="iv-total"><span>Total due</span><strong lang="th">{formatTHB(totals.due)}</strong></div>
            <p className="iv-paper-note">Prepared in the browser · not shared</p>
          </aside>
            {/* Copy and print sit with the invoice they act on, not under the form. */}
            <div className="iv-actions" role="group" aria-label="Invoice actions">
              <button className="as-button" type="button" onClick={copyInvoice}>{copyState === "copied" ? "Copied text" : copyState === "failed" ? "Copy blocked" : "Copy invoice text"}</button>
              <button className="as-plain" type="button" onClick={() => window.print()}>Print or save PDF</button>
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
          aria-label="Undo remove"
          onFocus={() => setToastFocused(true)}
          onBlur={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setToastFocused(false); }}
          onKeyDown={(event) => { if (event.key === "Escape") closeToast(); }}
        >
          <span>{removedLabel(removed.removals)}</span>
          <button ref={undoRef} type="button" className="as-plain" onClick={undo} aria-label={removed.removals.length === 1 ? "Undo remove" : `Undo remove of ${removed.removals.length} lines`}>Undo</button>
        </div>
      ) : null}

      <AppFoot source="https://github.com/bookchaowalit-website/commerce-invoice-generator-web" />
    </div>
  );
}
