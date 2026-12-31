import { isPromptPayId } from "@/lib/promptpay";
import { TEXT, type Lang } from "@/lib/text";

export type Line = { id: string; desc: string; qty: number; price: number };
/** Thai withholding-tax rates commonly applied to service invoices (percent of the pre-VAT amount). */
export const WHT_RATES = [0, 1, 2, 3, 5] as const;
export type WhtRate = (typeof WHT_RATES)[number];
export const VAT_RATE = 7;

/** The free-text fields a draft can hold besides the two names. All are optional: an empty one is left off the invoice. */
const DETAIL_FIELDS = ["number", "issued", "dueDate", "fromAddress", "fromTaxId", "toAddress", "toTaxId", "promptPay", "notes"] as const;
type Details = Record<(typeof DETAIL_FIELDS)[number], string>;
export const EMPTY_DETAILS = Object.fromEntries(DETAIL_FIELDS.map((name) => [name, ""])) as Details;

export type Draft = Details & { from: string; to: string; lines: Line[]; vat: boolean; wht: WhtRate };

export type Totals = { subtotal: number; vat: number; wht: number; due: number };

/**
 * Round half-up to the satang. `Math.round(x * 100) / 100` is wrong on binary
 * floats: 1.005 * 100 is 100.49999999999999, so 1.005 became 1.00 and a line
 * of 0.5 × 2.01 (exactly 1.005) was billed 1.00 instead of 1.01. Rounding the
 * scaled value to 15 significant digits first removes that representation
 * error before the half-up step. From a million million satang times a thousand
 * the whole satang alone take 16 digits, so there that step would drop one.
 */
export function roundSatang(value: number): number {
  const satang = value * 100;
  return Math.round(satang < 1e15 ? Number(satang.toPrecision(15)) : satang) / 100;
}

/**
 * The largest quantity or rate that can be typed (a million million). Far bigger numbers overflow when rounded, and
 * an overflowed amount is saved as null, which drops the line on the next load. Only typing is limited: a saved
 * amount is read back as it is.
 */
export const MAX_AMOUNT = 1e12;

/** Coerces user input to a finite, non-negative number with at most 2 decimals. */
export function toAmount(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return roundSatang(n);
}

export function lineTotal(line: Pick<Line, "qty" | "price">): number {
  return roundSatang(toAmount(line.qty) * toAmount(line.price));
}

export function invoiceTotal(lines: Line[]): number {
  return Math.round(lines.reduce((sum, line) => sum + lineTotal(line) * 100, 0)) / 100;
}

/** Percent of an amount, rounded half-up to the satang. */
function percentOf(amount: number, percent: number): number {
  return Math.round(Math.round(amount * 100) * percent / 100) / 100;
}

/**
 * Subtotal, optional 7% VAT, and withholding tax computed on the pre-VAT
 * subtotal (Thai practice), each rounded to the satang. Due = subtotal + VAT − WHT.
 */
export function invoiceTotals(draft: Pick<Draft, "lines" | "vat" | "wht">): Totals {
  const subtotal = invoiceTotal(draft.lines);
  const vat = draft.vat ? percentOf(subtotal, VAT_RATE) : 0;
  const wht = percentOf(subtotal, draft.wht);
  return { subtotal, vat, wht, due: roundSatang(subtotal + vat - wht) };
}

export function isWhtRate(value: unknown): value is WhtRate {
  return typeof value === "number" && (WHT_RATES as readonly number[]).includes(value);
}

export function formatTHB(amount: number): string {
  return "฿" + amount.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 2 });
}

const dateOptions = { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" } as const;
const dateFormats: Record<Lang, Intl.DateTimeFormat> = {
  th: new Intl.DateTimeFormat("th-TH-u-ca-buddhist", dateOptions),
  en: new Intl.DateTimeFormat("en-GB", dateOptions),
};

/**
 * The one way a date is written (invoice preview, copied text, and the hint under the date input):
 * "2026-12-10" → "10 Dec 2026", or "10 ธ.ค. 2569" (Buddhist year) in Thai. Month names, never numeric dd/mm or mm/dd, so it cannot be misread. A value that
 * is not a real calendar date (including "2026-02-31") is returned as typed.
 */
export function formatDate(iso: string, lang: Lang): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return iso;
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== iso) return iso;
  return dateFormats[lang].format(date);
}

export function invoiceText(draft: Draft, lang: Lang): string {
  const t = TEXT[lang];
  const optional = (label: string, value: string) => (value ? [`${label}: ${value}`] : []);
  return [
    t.textTitle + (draft.number ? " / " + draft.number : ""),
    t.notTaxInvoice,
    ...optional(t.textIssued, formatDate(draft.issued, lang)),
    ...optional(t.dueDate, formatDate(draft.dueDate, lang)),
    `${t.from}: ${draft.from}`,
    ...optional(t.fromAddress, draft.fromAddress),
    ...optional(t.fromTaxId, draft.fromTaxId),
    `${t.to}: ${draft.to}`,
    ...optional(t.toAddress, draft.toAddress),
    ...optional(t.toTaxId, draft.toTaxId),
    ...draft.lines.map((line) => `${line.desc || t.untitled} × ${toAmount(line.qty)} @ ${formatTHB(toAmount(line.price))} — ${formatTHB(lineTotal(line))}`),
    ...taxLines(draft, lang),
    ...(isPromptPayId(draft.promptPay) ? [`${t.promptPayShort}: ${draft.promptPay}`] : []),
    ...optional(t.notes, draft.notes),
  ].join("\n");
}

function taxLines(draft: Draft, lang: Lang): string[] {
  const t = TEXT[lang];
  const totals = invoiceTotals(draft);
  if (!draft.vat && draft.wht === 0) return [`${t.textTotal}: ` + formatTHB(totals.due)];
  return [
    `${t.subtotal}: ` + formatTHB(totals.subtotal),
    ...(draft.vat ? [`${t.vat(VAT_RATE)}: ` + formatTHB(totals.vat)] : []),
    ...(draft.wht ? [`${t.whtLine(draft.wht)}: −` + formatTHB(totals.wht)] : []),
    `${t.totalDue}: ` + formatTHB(totals.due),
  ];
}

function isLine(value: unknown): value is Line {
  if (typeof value !== "object" || value === null) return false;
  const line = value as Record<string, unknown>;
  return typeof line.id === "string" && typeof line.desc === "string" && typeof line.qty === "number" && typeof line.price === "number";
}

/** Reads a stored draft; fields an older draft does not have start empty. */
export function parseDraft(raw: string | null): Draft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw.replace(/^\uFEFF/, "")) as Record<string, unknown>;
    if (typeof data !== "object" || data === null || typeof data.from !== "string" || typeof data.to !== "string" || !Array.isArray(data.lines)) return null;
    return {
      ...(Object.fromEntries(DETAIL_FIELDS.map((name) => [name, typeof data[name] === "string" ? data[name] : ""])) as Details),
      from: data.from,
      to: data.to,
      // Repeated line ids would collide as React keys and be edited together.
      lines: data.lines.filter(isLine).filter((line, index, all) => all.findIndex((other) => isLine(other) && other.id === line.id) === index).map((line) => ({ ...line, qty: toAmount(line.qty), price: toAmount(line.price) })),
      vat: data.vat === true,
      wht: isWhtRate(data.wht) ? data.wht : 0,
    };
  } catch {
    return null;
  }
}
