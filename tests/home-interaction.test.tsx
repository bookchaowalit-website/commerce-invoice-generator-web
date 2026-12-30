// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import Home from "@/app/page";
import { parseLogo } from "@/lib/logo";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root;
let host: HTMLDivElement;
const $ = <T extends Element = HTMLElement>(selector: string) => host.querySelector(selector) as T | null;
const button = (text: string, scope: ParentNode = host) => [...scope.querySelectorAll("button")].find((b) => b.textContent?.trim().startsWith(text)) as HTMLButtonElement;
const press = (el: Element, detail = 1) => act(() => { el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail })); });
const paperLines = () => [...host.querySelectorAll(".iv-paper-lines li span")].map((el) => el.textContent?.split(" ×")[0]);
function type(el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement, value: string) {
  act(() => {
    if (el instanceof HTMLSelectElement) {
      const option = [...el.options].find((item) => item.value === value);
      if (option) option.selected = true;
      else {
        // An out-of-range value can only arrive from a tampered DOM: add it so the handler sees it.
        const extra = document.createElement("option");
        extra.value = value;
        el.append(extra);
        extra.selected = true;
      }
    }
    else Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), "value")!.set!.call(el, value);
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? "change" : "input", { bubbles: true }));
  });
}
const flush = async () => { await act(async () => { await Promise.resolve(); }); };

function mount() {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
  act(() => root.render(<Home />));
}
// The blocks below read the English page; "Thai and English" covers the Thai default and the switch.
beforeEach(() => { localStorage.clear(); localStorage.setItem("invoice-generator-lang", '"en"'); mount(); });
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("draft", () => {
  it("dates a new draft today and shows it on the paper", () => {
    const issued = $<HTMLInputElement>("#issued")!;
    expect(issued.value).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect($(".iv-paper-top time")!.getAttribute("datetime")).toBe(issued.value);
    type(issued, "2026-01-05");
    expect($(".iv-paper-top")!.textContent).toContain("5 Jan 2026");
    type(issued, "");
    expect($(".iv-paper-top time")).toBeNull();
  });

  it("shows under the date input the same date the invoice prints", () => {
    const issued = $<HTMLInputElement>("#issued")!;
    expect($(".iv-date-hint")!.textContent).toContain(`Shown on the invoice as`);
    expect($("#issued")!.getAttribute("aria-describedby")).toBe("issued-hint");
    type(issued, "2026-12-10");
    const hint = $("#issued-hint time")!;
    expect(hint.textContent).toBe("10 Dec 2026");
    expect(hint.getAttribute("datetime")).toBe("2026-12-10");
    expect($(".iv-paper-top time")!.textContent).toBe(hint.textContent);
    type(issued, "");
    expect($(".iv-date-hint")!.textContent).toBe("No date on the invoice yet");
  });

  it("keeps a saved draft's empty date empty after a reload (only a new draft is dated today)", async () => {
    await flush();
    const saved = JSON.parse(localStorage.getItem("invoice-generator-draft-v2")!);
    act(() => root.unmount());
    host.remove();
    localStorage.setItem("invoice-generator-draft-v2", JSON.stringify({ ...saved, issued: "" }));
    mount();
    await flush();
    expect($<HTMLInputElement>("#issued")!.value).toBe("");
    expect($(".iv-paper-top time")).toBeNull();
    expect(JSON.parse(localStorage.getItem("invoice-generator-draft-v2")!).issued).toBe("");
  });

  it("lets a long invoice number wrap instead of widening the page", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(`${process.cwd()}/app/globals.css`, "utf8");
    expect(css).toMatch(/\.iv-paper-top span \{[^}]*min-width: 0;[^}]*overflow-wrap: anywhere;/);
    expect(css).not.toMatch(/\.iv-layout \{ grid-template-columns: 1fr; \}/);
  });

  it("names each line's Qty and Rate fields after the line item", () => {
    const names = [...host.querySelectorAll<HTMLLabelElement>(".iv-line label")].map((label) => label.textContent?.trim());
    const items = [...host.querySelectorAll<HTMLInputElement>(".iv-desc input")].map((input) => input.value);
    expect(items.length).toBeGreaterThan(0);
    items.forEach((item, index) => {
      expect(names).toContain(`Qty for ${item || `item ${index + 1}`}`);
      expect(names).toContain(`Rate (THB) for ${item || `item ${index + 1}`}`);
    });
  });

  it("prints dark ink on white paper even when the OS is in dark mode", async () => {
    const { readFileSync } = await import("node:fs");
    const css = readFileSync(`${process.cwd()}/app/globals.css`, "utf8");
    const print = css.split("@media print")[1] ?? "";
    expect(print).toMatch(/:root \{[^}]*color-scheme: light;[^}]*--as-bg: #ffffff;[^}]*--as-surface: #ffffff;[^}]*--as-fg: #1d1d1f;/);
  });

  it("edits parties, lines and taxes, and the totals follow", () => {
    type($<HTMLInputElement>("#from")!, "");
    type($<HTMLInputElement>("#to")!, "");
    type($<HTMLInputElement>("#number")!, "");
    expect($(".iv-parties")!.textContent).toContain("Unnamed sender");
    expect($(".iv-parties")!.textContent).toContain("Unnamed client");
    expect($(".iv-paper-top")!.textContent).toContain("Draft");
    const [desc, qty, rate] = [...host.querySelectorAll<HTMLInputElement>(".iv-line")[0].querySelectorAll("input")];
    type(desc, "");
    type(qty, "2");
    type(rate, "1000");
    expect(paperLines()[0]).toBe("Untitled line");
    act(() => { const box = host.querySelector<HTMLInputElement>(".iv-check input")!; box.click(); });
    type($<HTMLSelectElement>("#wht")!, "3");
    type($<HTMLSelectElement>("#wht")!, "4"); // not an allowed rate: ignored
    // 2,000 + 500 = 2,500; VAT 175; WHT 75; due 2,600.
    expect($(".iv-taxes")!.textContent).toContain("Withholding tax 3%");
    expect($(".iv-total")!.textContent).toContain("฿2,600");
  });
});

describe("lines", () => {
  it("adds a line, removes one with Undo, and shows the empty state", () => {
    press(button("Add line"));
    expect(paperLines()).toEqual(["Consulting", "Hosting", "New line"]);
    press($("[aria-label='Remove Hosting']")!);
    expect(paperLines()).toEqual(["Consulting", "New line"]);
    press(button("Undo", $(".as-toast")!));
    expect(paperLines()).toEqual(["Consulting", "Hosting", "New line"]);
    press($("[aria-label='Remove Consulting']")!);
    press($("[aria-label='Remove Hosting']")!);
    press($("[aria-label='Remove New line']")!, 0);
    expect($(".iv-empty")!.textContent).toContain("No line items");
    expect($(".iv-paper-empty")).not.toBeNull();
  });

  it("the toast closes on its own and on Escape", () => {
    vi.useFakeTimers();
    press($("[aria-label='Remove Hosting']")!);
    act(() => { vi.runOnlyPendingTimers(); });
    expect($(".as-toast")).toBeNull();
    press($("[aria-label='Remove Consulting']")!);
    const toast = $(".as-toast")!;
    act(() => { toast.dispatchEvent(new FocusEvent("focusin", { bubbles: true })); });
    act(() => { toast.dispatchEvent(new FocusEvent("focusout", { bubbles: true })); });
    act(() => { toast.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });
    expect($(".as-toast")).toBeNull();
  });
});

describe("copy and print", () => {
  it("keeps copy and print with the invoice preview, not under the form", () => {
    const side = $("#invoice")!.parentElement!;
    expect(side.contains(button("Copy invoice text"))).toBe(true);
    expect(side.contains(button("Print or save PDF"))).toBe(true);
    expect($(".iv-form")!.contains(button("Copy invoice text"))).toBe(false);
  });

  it("copies the text, reports a blocked clipboard, and prints", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    press(button("Copy invoice text"));
    await flush();
    expect(writeText).toHaveBeenCalledWith(expect.stringContaining("INVOICE / THB / INV-001"));
    expect(button("Copied text")).toBeTruthy();
    writeText.mockRejectedValueOnce(new Error("blocked"));
    press(button("Copied text"));
    await flush();
    expect($("[role='status']")!.textContent).toContain("blocked");
    const print = vi.fn();
    Object.defineProperty(window, "print", { value: print, configurable: true });
    press(button("Print or save PDF"));
    expect(print).toHaveBeenCalled();
  });
});

describe("batch Undo", () => {
  // detail 0 = keyboard (Enter/Space) click, 1 = pointer click.
  const lineIds = () => [...host.querySelectorAll<HTMLElement>(".iv-line[data-item]")].map((row) => row.dataset.item);
  const removeButton = (i: number) => host.querySelectorAll<HTMLElement>(".iv-line[data-item]")[i].querySelector<HTMLButtonElement>(".as-danger")!;
  const undoButton = () => $<HTMLButtonElement>(".as-toast button")!;
  const escape = () => act(() => { $(".as-toast")!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })); });

  it("consecutive removes restore together with one Undo", () => {
    vi.useFakeTimers();
    press(button("Add line"));
    const before = lineIds();
    expect(paperLines()).toEqual(["Consulting", "Hosting", "New line"]);
    press(removeButton(1));
    act(() => { vi.advanceTimersByTime(4000); });
    press(removeButton(0));
    expect(paperLines()).toEqual(["New line"]);
    expect($(".as-toast span")!.textContent).toBe("Removed 2 lines");
    expect(undoButton().getAttribute("aria-label")).toBe("Undo remove of 2 lines");
    // The second removal restarted the 6 s window: 4 s later it is still open.
    act(() => { vi.advanceTimersByTime(4000); });
    press(undoButton());
    expect(lineIds()).toEqual(before);
    expect(paperLines()).toEqual(["Consulting", "Hosting", "New line"]);
    expect($(".as-toast")).toBeNull();
    expect($(".as-sr[role=status]")!.textContent).toBe("Restored 2 lines.");
  });

  it("keyboard remove focuses Undo; Undo focuses the restored line, Escape the next one", () => {
    const before = lineIds();
    press(removeButton(0), 0);
    expect(document.activeElement).toBe(undoButton());
    press(undoButton(), 0);
    expect(lineIds()).toEqual(before);
    expect(document.activeElement).toBe(removeButton(0));
    press(removeButton(0), 0);
    escape();
    expect($(".as-toast")).toBeNull();
    expect(document.activeElement).toBe(removeButton(0));
    // No line left to land on: Add line.
    press(removeButton(0), 0);
    escape();
    expect(document.activeElement).toBe(button("Add line"));
  });
});

describe("Thai and English", () => {
  const remount = (stored: Record<string, string>) => {
    act(() => root.unmount());
    host.remove();
    localStorage.clear();
    for (const [key, value] of Object.entries(stored)) localStorage.setItem(key, value);
    mount();
  };

  it("starts in Thai, and the switch changes the page, <html lang>, the title and the untouched sample", async () => {
    remount({});
    await flush();
    expect(document.documentElement.lang).toBe("th");
    expect($("h1")!.textContent).toBe("ทำใบแจ้งหนี้ให้ยอดลงตัว");
    expect(paperLines()).toEqual(["ค่าที่ปรึกษา", "ค่าโฮสติ้ง"]);
    type($<HTMLInputElement>("#issued")!, "2026-12-10");
    expect($(".iv-paper-top time")!.textContent).toBe("10 ธ.ค. 2569");
    press(button("English"));
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toContain("Free THB invoice maker");
    expect($("h1")!.textContent).toBe("Make the paper add up.");
    expect(paperLines()).toEqual(["Consulting", "Hosting"]);
    expect($(".iv-paper-top time")!.textContent).toBe("10 Dec 2026");
    expect(localStorage.getItem("invoice-generator-lang")).toBe('"en"');
    press(button("ไทย"));
    expect(document.documentElement.lang).toBe("th");
  });

  it("leaves a draft the user has edited as typed when the language changes", () => {
    type($<HTMLInputElement>("#to")!, "Example Buyer");
    press(button("ไทย"));
    expect($<HTMLInputElement>("#to")!.value).toBe("Example Buyer");
    expect(paperLines()).toEqual(["Consulting", "Hosting"]);
  });

  it("opens a draft saved before the new fields existed", () => {
    const old = { number: "INV-007", issued: "2026-11-19", from: "Old Sender", to: "Old Client", lines: [{ id: "a", desc: "Old work", qty: 2, price: 250 }], vat: true, wht: 3 };
    remount({ "invoice-generator-draft-v2": JSON.stringify(old) });
    expect(paperLines()).toEqual(["Old work"]);
    expect($("#invoice")!.textContent).toContain("INV-007");
    expect($(".iv-total")!.textContent).toContain("฿520");
    expect(JSON.parse(localStorage.getItem("invoice-generator-draft-v2")!)).toMatchObject(old);
  });
});

describe("addresses, due date, notes and PromptPay", () => {
  it("shows the filled-in fields on the invoice and leaves empty ones off", () => {
    const paper = () => $("#invoice")!.textContent!;
    expect(paper()).not.toContain("Tax ID");
    expect($(".iv-due")).toBeNull();
    type($<HTMLTextAreaElement>("#from-address")!, "1 Example Road");
    type($<HTMLInputElement>("#from-tax-id")!, "1111111111119");
    type($<HTMLTextAreaElement>("#to-address")!, "2 Sample Street");
    type($<HTMLInputElement>("#to-tax-id")!, "2222222222227");
    type($<HTMLTextAreaElement>("#notes")!, "Thank you");
    type($<HTMLInputElement>("#issued")!, "2026-12-10");
    type($<HTMLInputElement>("#due-date")!, "2026-12-01");
    expect($("#due-date-hint")!.textContent).toContain("before the issue date");
    type($<HTMLInputElement>("#due-date")!, "2027-01-09");
    expect($("#due-date-hint")!.textContent).not.toContain("before the issue date");
    for (const text of ["1 Example Road", "Tax ID 1111111111119", "2 Sample Street", "Tax ID 2222222222227", "Thank you", "Due date 9 Jan 2027", "This document is not a tax invoice."]) expect(paper()).toContain(text);
  });

  it("draws a PromptPay QR for the net total only when the number and the total are usable", () => {
    const hint = () => $("#promptpay-hint")!.textContent;
    const input = $<HTMLInputElement>("#promptpay")!;
    expect($(".iv-qr")).toBeNull();
    type(input, "12345");
    expect(hint()).toContain("Not a valid");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect($(".iv-qr")).toBeNull();
    type(input, "0800000000");
    expect($(".iv-qr")!.getAttribute("aria-label")).toBe("PromptPay QR for ฿8,000");
    const before = $(".iv-qr path")!.getAttribute("d");
    type($<HTMLSelectElement>("#wht")!, "3");
    expect($(".iv-qr")!.getAttribute("aria-label")).toBe("PromptPay QR for ฿7,760");
    expect($(".iv-qr path")!.getAttribute("d")).not.toBe(before);
    press($("[aria-label='Remove Hosting']")!);
    press($("[aria-label='Remove Consulting']")!);
    expect($(".iv-qr")).toBeNull();
    expect(hint()).toContain("A QR needs a total due");
  });
});

describe("logo", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  const pick = async (file: File) => {
    const input = $<HTMLInputElement>("#logo")!;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    await act(async () => { input.dispatchEvent(new Event("change", { bubbles: true })); await new Promise((done) => setTimeout(done, 0)); });
  };

  it("shrinks the picked image, keeps it in this browser only, and removes it", async () => {
    const drawImage = vi.fn();
    vi.stubGlobal("createImageBitmap", vi.fn().mockResolvedValue({ width: 960, height: 240, close: vi.fn() }));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as unknown as null);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(PNG);
    const request = vi.fn();
    vi.stubGlobal("fetch", request);
    await pick(new File(["x"], "logo.png", { type: "image/png" }));
    expect(drawImage.mock.calls[0].slice(1)).toEqual([0, 0, 480, 120]);
    expect($(".iv-logo")!.getAttribute("src")).toBe(PNG);
    expect(localStorage.getItem("invoice-generator-logo-v1")).toBe(JSON.stringify(PNG));
    expect(localStorage.getItem("invoice-generator-draft-v2")).not.toContain("base64");
    expect(request).not.toHaveBeenCalled();
    press(button("Remove logo"));
    expect($(".iv-logo")).toBeNull();
    expect(localStorage.getItem("invoice-generator-logo-v1")).toBe("null");
    vi.unstubAllGlobals();
  });

  it("ignores an image that finishes decoding after a newer pick or a removal", async () => {
    const bitmap = { width: 10, height: 10, close: vi.fn() };
    const finish: (() => void)[] = [];
    vi.stubGlobal("createImageBitmap", vi.fn(() => new Promise((done) => finish.push(() => done(bitmap)))));
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage: vi.fn() } as unknown as null);
    const NEWER = "data:image/png;base64,bmV3ZXI=";
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue(NEWER);
    const settle = (index: number) => act(async () => { finish[index](); await new Promise((done) => setTimeout(done, 0)); });
    const file = () => new File(["x"], "logo.png", { type: "image/png" });
    await pick(file());
    await pick(file());
    await settle(1);
    toDataURL.mockReturnValue(PNG);
    await settle(0);
    expect($(".iv-logo")!.getAttribute("src")).toBe(NEWER);
    const cleared = vi.spyOn($<HTMLInputElement>("#logo")!, "value", "set");
    await pick(file());
    // Cleared while still decoding, so the same file can be picked again after Remove.
    expect(cleared).toHaveBeenCalledWith("");
    press(button("Remove logo"));
    await settle(2);
    expect($(".iv-logo")).toBeNull();
    expect(localStorage.getItem("invoice-generator-logo-v1")).toBe("null");
    vi.unstubAllGlobals();
  });

  it("refuses files that are not a supported image, and stored values that are not a PNG", async () => {
    await pick(new File(["<svg/>"], "logo.svg", { type: "image/svg+xml" }));
    expect($(".iv-logo")).toBeNull();
    expect($("#logo-hint")!.textContent).toContain("could not be read");
    expect(parseLogo(JSON.stringify("https://example.test/logo.png"))).toBeNull();
    expect(parseLogo("{bad")).toBeNull();
    expect(parseLogo(JSON.stringify(PNG))).toBe(PNG);
  });
});
