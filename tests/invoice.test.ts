import { describe, expect, it } from "vitest";
import { EMPTY_DETAILS, formatDate, formatTHB, invoiceText, invoiceTotal, invoiceTotals, lineTotal, parseDraft, toAmount, type Draft } from "@/lib/invoice";

describe("amounts", () => {
  it("coerces invalid or negative input to zero", () => {
    expect(toAmount("")).toBe(0);
    expect(toAmount(Number.NaN)).toBe(0);
    expect(toAmount(-5)).toBe(0);
    expect(toAmount("12.345")).toBe(12.35);
  });

  it("reads a saved amount back as it was, however large", () => {
    const saved = JSON.stringify({ from: "a", to: "b", lines: [{ id: "1", desc: "Big", qty: 5e12, price: 2 }] });
    expect(parseDraft(saved)!.lines[0].qty).toBe(5e12);
  });

  it("totals lines without floating point drift", () => {
    expect(lineTotal({ qty: 3, price: 0.1 })).toBe(0.3);
    expect(invoiceTotal([{ id: "a", desc: "", qty: 5, price: 1500 }, { id: "b", desc: "", qty: 1, price: 500 }, { id: "c", desc: "", qty: -2, price: 100 }])).toBe(8000);
  });

  it("formats baht with up to two decimals", () => {
    expect(formatTHB(8000)).toBe("฿8,000");
    expect(formatTHB(0.5)).toBe("฿0.5");
  });
});

describe("formatDate", () => {
  it("writes the date with a month name, day first, so dd/mm and mm/dd cannot be confused", () => {
    expect(formatDate("2026-12-10", "en")).toBe("10 Dec 2026");
    expect(formatDate("2026-01-05", "en")).toBe("5 Jan 2026");
    expect(formatDate("2026-09-30", "en")).toBe("30 Sept 2026");
  });

  it("gives the same text whatever timezone the runtime is in", () => {
    const zones = ["UTC", "Asia/Bangkok", "America/Los_Angeles", "Pacific/Kiritimati"];
    const original = process.env.TZ;
    try {
      for (const zone of zones) {
        process.env.TZ = zone;
        expect(formatDate("2026-12-01", "en")).toBe("1 Dec 2026");
        expect(formatDate("2026-03-31", "en")).toBe("31 Mar 2026");
      }
    } finally {
      if (original === undefined) delete process.env.TZ;
      else process.env.TZ = original;
    }
  });

  it("returns anything that is not a real calendar date as typed", () => {
    expect(formatDate("", "en")).toBe("");
    expect(formatDate("12/10/2026", "en")).toBe("12/10/2026");
    expect(formatDate("2026-02-31", "en")).toBe("2026-02-31");
    expect(formatDate("2026-13-01", "en")).toBe("2026-13-01");
  });
});

describe("invoiceText", () => {
  it("renders a plain-text invoice", () => {
    const draft: Draft = { ...EMPTY_DETAILS, number: "INV-001", issued: "2026-09-30", from: "Me", to: "You", lines: [{ id: "1", desc: "Work", qty: 2, price: 1000 }], vat: false, wht: 0 };
    expect(invoiceText(draft, "en")).toBe("INVOICE / THB / INV-001\nThis document is not a tax invoice.\nIssued: 30 Sept 2026\nFrom: Me\nBill to: You\nWork × 2 @ ฿1,000 — ฿2,000\nTotal: ฿2,000");
  });

  it("writes every filled-in field in Thai, with Buddhist-era dates", () => {
    const draft: Draft = {
      number: "INV-002", issued: "2026-12-10", dueDate: "2027-01-09", from: "ร้านตัวอย่าง", fromAddress: "1 ถนนสมมติ", fromTaxId: "1111111111119", to: "ลูกค้าตัวอย่าง", toAddress: "2 ถนนสมมติ", toTaxId: "2222222222227",
      lines: [{ id: "1", desc: "ออกแบบ", qty: 1, price: 1000 }], vat: false, wht: 3, promptPay: "0800000000", notes: "โอนแล้วแจ้งด้วย",
    };
    expect(invoiceText(draft, "th").split("\n")).toEqual([
      "ใบแจ้งหนี้ / THB / INV-002", "เอกสารนี้ไม่ใช่ใบกำกับภาษี", "วันที่ออก: 10 ธ.ค. 2569", "วันครบกำหนด: 9 ม.ค. 2570",
      "ผู้ออกใบแจ้งหนี้: ร้านตัวอย่าง", "ที่อยู่ผู้ออก: 1 ถนนสมมติ", "เลขผู้เสียภาษีผู้ออก: 1111111111119",
      "ลูกค้า: ลูกค้าตัวอย่าง", "ที่อยู่ลูกค้า: 2 ถนนสมมติ", "เลขผู้เสียภาษีลูกค้า: 2222222222227",
      "ออกแบบ × 1 @ ฿1,000 — ฿1,000", "ยอดก่อน VAT: ฿1,000", "ภาษีหัก ณ ที่จ่าย 3%: −฿30", "ยอดที่ต้องชำระ: ฿970",
      "พร้อมเพย์: 0800000000", "หมายเหตุ: โอนแล้วแจ้งด้วย",
    ]);
  });
});

describe("parseDraft", () => {
  it("upgrades older drafts and drops malformed lines", () => {
    const raw = JSON.stringify({ from: "A", to: "B", lines: [{ id: "1", desc: "x", qty: 1, price: 2 }, { id: 2 }] });
    expect(parseDraft(raw)).toEqual({ ...EMPTY_DETAILS, from: "A", to: "B", lines: [{ id: "1", desc: "x", qty: 1, price: 2 }], vat: false, wht: 0 });
    // A draft saved before the address, tax ID, due date, PromptPay and notes fields existed keeps all it had.
    const saved = { number: "INV-001", issued: "2026-12-01", from: "A", to: "B", lines: [{ id: "1", desc: "x", qty: 1, price: 2 }], vat: true, wht: 3 };
    expect(parseDraft(JSON.stringify(saved))).toEqual({ ...EMPTY_DETAILS, ...saved });
    expect(parseDraft(JSON.stringify({ ...saved, notes: 5, dueDate: null }))).toMatchObject({ notes: "", dueDate: "" });
    expect(parseDraft("[]")).toBeNull();
    expect(parseDraft("{bad")).toBeNull();
  });
});

describe("VAT and withholding tax", () => {
  const lines = [{ id: "1", desc: "Design", qty: 1, price: 10000 }];

  it("adds 7% VAT and withholds on the pre-VAT subtotal", () => {
    expect(invoiceTotals({ lines, vat: true, wht: 3 })).toEqual({ subtotal: 10000, vat: 700, wht: 300, due: 10400 });
    expect(invoiceTotals({ lines, vat: false, wht: 0 })).toEqual({ subtotal: 10000, vat: 0, wht: 0, due: 10000 });
  });

  it("rounds each tax half-up to the satang", () => {
    const odd = [{ id: "1", desc: "", qty: 1, price: 333.33 }];
    // 333.33 × 7% = 23.3331 → 23.33; × 3% = 9.9999 → 10.00
    expect(invoiceTotals({ lines: odd, vat: true, wht: 3 })).toEqual({ subtotal: 333.33, vat: 23.33, wht: 10, due: 346.66 });
    // 0.5 satang rounds up: 150.5 × 1% = 1.505 → 1.51
    expect(invoiceTotals({ lines: [{ id: "1", desc: "", qty: 1, price: 150.5 }], vat: false, wht: 1 }).wht).toBe(1.51);
  });

  it("prints the tax breakdown only when a tax applies", () => {
    const draft: Draft = { ...EMPTY_DETAILS, number: "", issued: "", from: "Me", to: "You", lines, vat: true, wht: 3 };
    expect(invoiceText(draft, "en").split("\n").slice(-4)).toEqual(["Subtotal: ฿10,000", "VAT 7%: ฿700", "Withholding tax 3%: −฿300", "Total due: ฿10,400"]);
  });

  it("keeps valid stored tax settings and drops invalid ones", () => {
    const base = { from: "A", to: "B", lines: [] };
    expect(parseDraft(JSON.stringify({ ...base, vat: true, wht: 5 }))).toMatchObject({ vat: true, wht: 5 });
    expect(parseDraft(JSON.stringify({ ...base, vat: "yes", wht: 4 }))).toMatchObject({ vat: false, wht: 0 });
  });
});

describe("satang rounding edge cases", () => {
  it("rounds half a satang up even when the float sits just below .5", () => {
    expect(toAmount(1.005)).toBe(1.01);
    expect(toAmount("8.345")).toBe(8.35);
    expect(lineTotal({ qty: 0.5, price: 2.01 })).toBe(1.01);
    expect(lineTotal({ qty: 1.5, price: 0.67 })).toBe(1.01);
    expect(lineTotal({ qty: 3, price: 1.15 })).toBe(3.45);
  });

  it("keeps the last satang of an amount above ten million million", () => {
    expect(toAmount(10_000_010_110_000.01)).toBe(10_000_010_110_000.01);
    expect(formatTHB(lineTotal({ qty: 1, price: 10_000_010_110_000.01 }))).toBe("฿10,000,010,110,000.01");
  });

  it("keeps totals on whole satang for a VAT + WHT invoice", () => {
    const totals = invoiceTotals({ lines: [{ id: "a", desc: "", qty: 0.5, price: 2.01 }], vat: true, wht: 3 });
    expect(totals).toEqual({ subtotal: 1.01, vat: 0.07, wht: 0.03, due: 1.05 });
  });

  it("drops repeated line ids and accepts a BOM-prefixed saved draft", () => {
    const raw = "﻿" + JSON.stringify({ from: "a", to: "b", lines: [{ id: "1", desc: "x", qty: 1, price: 1 }, { id: "1", desc: "y", qty: 2, price: 2 }] });
    expect(parseDraft(raw)?.lines.map((line) => line.desc)).toEqual(["x"]);
  });
});
