import { expect, open, ready, test, watch } from "./fixtures";
import type { Page } from "@playwright/test";

const paper = (page: Page) => page.getByLabel("Invoice preview");

/** Replaces the draft with the given lines through the form, as a person would. */
async function setLines(page: Page, lines: { desc: string; qty: string; price: string }[]) {
  const have = await page.getByRole("button", { name: /^Remove / }).count();
  for (let i = have; i < lines.length; i++)
    await page.getByRole("button", { name: "Add line" }).click();
  for (let i = have; i > lines.length; i--)
    await page
      .getByRole("button", { name: /^Remove / })
      .last()
      .click();
  for (let i = 0; i < lines.length; i++) {
    const row = page.locator(".iv-line").nth(i);
    await row.getByLabel(/^Item /).fill(lines[i].desc);
    await row.getByLabel(/^Qty/).fill(lines[i].qty);
    await row.getByLabel(/^Rate/).fill(lines[i].price);
  }
}

test("a typed invoice adds up, survives a reload and prints what the screen shows", async ({
  page,
  context,
}) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await open(page);
  await page.getByLabel("From").fill("ร้านตัวอย่าง จำกัด");
  await page.getByLabel("Bill to").fill("Acme Co.");
  await page.getByLabel("Invoice no.").fill("INV-042");
  await page.getByLabel("Issue date").fill("2026-12-10");
  await expect(page.getByText("Shown on the invoice as 10 Dec 2026")).toBeVisible();
  await setLines(page, [
    { desc: "Design", qty: "3", price: "1234.56" },
    { desc: "Hosting", qty: "0.5", price: "2.01" },
  ]);
  await page.getByLabel("Add VAT 7%").check();
  await page.getByLabel("Withholding tax").selectOption("3");
  // 3 x 1234.56 = 3703.68; 0.5 x 2.01 = 1.005 -> 1.01; subtotal 3704.69
  // VAT 259.3283 -> 259.33; WHT 111.1407 -> 111.14; due 3852.88
  const screen = paper(page);
  await expect(screen).toContainText("Subtotal฿3,704.69");
  await expect(screen).toContainText("VAT 7%฿259.33");
  await expect(screen).toContainText("Withholding tax 3%−฿111.14");
  await expect(screen.locator(".iv-total")).toContainText("฿3,852.88");
  await expect(page.locator(".iv-summary")).toContainText("฿3,852.88");

  await page.getByRole("button", { name: "Copy invoice text" }).click();
  await expect(page.getByRole("button", { name: "Copied text" })).toBeVisible();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain("Total due: ฿3,852.88");
  expect(copied).toContain("VAT 7%: ฿259.33");

  await page.emulateMedia({ media: "print" });
  await expect(page.getByRole("heading", { name: "Make the paper add up." })).toBeHidden();
  await expect(page.getByLabel("From")).toBeHidden();
  await expect(screen).toBeVisible();
  await expect(screen).toContainText("INV-042");
  await expect(screen).toContainText("10 Dec 2026");
  await expect(screen.locator(".iv-total")).toContainText("฿3,852.88");
  await page.emulateMedia({ media: "screen" });

  await page.reload();
  await ready(page);
  await expect(page.getByLabel("Invoice no.")).toHaveValue("INV-042");
  await expect(paper(page).locator(".iv-total")).toContainText("฿3,852.88");
});

test("money arithmetic matches a hand calculation across tax choices", async ({ page }) => {
  await open(page);
  // [qty, rate, vat, wht, subtotal, vat amount, wht amount, due]
  const cases: [string, string, boolean, string, string, string, string, string][] = [
    ["1", "0.01", true, "0", "0.01", "0", "0", "0.01"], // 0.0007 VAT rounds to 0
    ["1", "0.07", true, "0", "0.07", "0", "0", "0.07"], // 0.0049 -> 0
    ["1", "0.5", true, "0", "0.5", "0.04", "0", "0.54"], // 0.035 half-up -> 0.04
    ["3", "0.1", false, "5", "0.3", "0", "0.02", "0.28"], // 0.015 half-up -> 0.02
    ["7", "19.99", true, "1", "139.93", "9.8", "1.4", "148.33"],
    ["1", "99999999.99", true, "3", "99,999,999.99", "7,000,000", "3,000,000", "103,999,999.99"],
  ];
  for (const [qty, price, vat, wht, sub, vatAmount, whtAmount, due] of cases) {
    await setLines(page, [{ desc: "Item", qty, price }]);
    await page.getByLabel("Add VAT 7%").setChecked(vat);
    await page.getByLabel("Withholding tax").selectOption(wht);
    const screen = paper(page);
    await expect(screen.locator(".iv-total strong")).toHaveText(`฿${due}`);
    // Each amount is checked exactly, in its own row: "฿0" is also inside "฿0.01".
    const amount = (label: string) =>
      screen.locator(".iv-taxes > div").filter({ hasText: label }).locator("dd");
    if (vat || wht !== "0") await expect(amount("Subtotal")).toHaveText(`฿${sub}`);
    if (vat) await expect(amount("VAT")).toHaveText(`฿${vatAmount}`);
    if (wht !== "0") await expect(amount("Withholding tax")).toHaveText(`−฿${whtAmount}`);
  }
});

test("lines: add, remove, undo, none left, and keyboard only", async ({ page }) => {
  await open(page);
  await page.getByRole("button", { name: "Add line" }).click();
  await expect(page.locator(".iv-line")).toHaveCount(3);
  await page.getByRole("button", { name: "Remove Hosting" }).click();
  await page.getByRole("group", { name: "Undo remove" }).getByRole("button").click();
  await expect(page.getByLabel("Item 2")).toHaveValue("Hosting");

  for (const name of ["Remove Consulting", "Remove Hosting", "Remove New line"])
    await page.getByRole("button", { name }).click();
  await expect(page.getByText("No line items")).toBeVisible();
  await expect(paper(page)).toContainText("Add a line to begin.");
  await expect(paper(page).locator(".iv-total")).toContainText("฿0");
  await page.getByRole("button", { name: "Undo remove of 3 lines" }).click();
  await expect(page.locator(".iv-line")).toHaveCount(3);

  // Keyboard only: tab to Add line and press Enter.
  await page.getByRole("button", { name: "Add line" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(".iv-line")).toHaveCount(4);
});

test("wrong input never breaks the totals", async ({ page }) => {
  await open(page);
  const row = page.locator(".iv-line").first();
  await row.getByLabel(/^Qty/).fill("-4");
  await expect(paper(page).locator(".iv-total strong")).toHaveText("฿500");
  await row.getByLabel(/^Qty/).fill("");
  await expect(paper(page).locator(".iv-total strong")).toHaveText("฿500");
  await row.getByLabel(/^Qty/).fill("2");
  await row.getByLabel(/^Rate/).fill("1e400");
  await expect(paper(page).locator(".iv-total strong")).toHaveText("฿500");
  await row.getByLabel(/^Rate/).fill("10");
  await expect(paper(page).locator(".iv-total strong")).toHaveText("฿520");
  await page.getByLabel("From").fill("");
  await page.getByLabel("Bill to").fill("");
  await page.getByLabel("Invoice no.").fill("");
  await expect(paper(page)).toContainText("Unnamed sender");
  await expect(paper(page)).toContainText("Unnamed client");
  await expect(paper(page)).toContainText("Draft");
});

test("typing a rate keystroke by keystroke gives the number that was typed", async ({ page }) => {
  await open(page);
  const rate = page.locator(".iv-line").first().getByLabel(/^Rate/);
  await rate.fill("");
  await rate.pressSequentially("250.50");
  await expect(rate).toHaveValue("250.50");
  await expect(paper(page).locator(".iv-paper-lines li").first()).toContainText("฿1,252.5");
});

test("damaged or full storage leaves a working invoice", async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem("seeded")) {
      sessionStorage.setItem("seeded", "1");
      localStorage.setItem("invoice-generator-draft-v2", "{broken");
    }
  });
  await open(page);
  await expect(page.getByLabel("Invoice no.")).toHaveValue("INV-001");
  await expect(paper(page).locator(".iv-total strong")).toHaveText("฿8,000");

  await page.evaluate(() => {
    Storage.prototype.setItem = () => {
      throw new DOMException("full", "QuotaExceededError");
    };
  });
  await page.getByLabel("Invoice no.").fill("INV-777");
  await expect(paper(page)).toContainText("INV-777");
});

test("a blocked clipboard is reported", async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: () => Promise.reject(new Error("no")) },
    });
  });
  await open(page);
  await page.getByRole("button", { name: "Copy invoice text" }).click();
  await expect(page.getByRole("button", { name: "Copy blocked" })).toBeVisible();
});

test("the MCP endpoint answers and a bad request is refused readably", async ({ request }) => {
  const ok = await request.post("/api/mcp", {
    data: { jsonrpc: "2.0", id: 1, method: "tools/list" },
  });
  expect(ok.status()).toBe(200);
  expect(JSON.stringify(await ok.json())).toContain("get_app_info");
  const bad = await request.post("/api/mcp", {
    data: "not json",
    headers: { "content-type": "application/json" },
  });
  expect(bad.status()).toBeLessThan(500);
  expect(await bad.text()).toContain("error");
});

test("security headers, and a real 404 page", async ({ request, page, baseURL }) => {
  const home = await request.get("/");
  expect(home.headers()).toMatchObject({
    "x-content-type-options": "nosniff",
    "referrer-policy": "strict-origin-when-cross-origin",
  });
  // The exact list: only our own sites may frame the app.
  expect(home.headers()["content-security-policy"]).toBe(
    "frame-ancestors 'self' https://bookchaowalit.com https://*.bookchaowalit.com",
  );
  const missing = await request.get("/no-such-page");
  expect(missing.status()).toBe(404);
  expect(await missing.text()).toContain("<h1");
  void page;
  void baseURL;
  void watch;
});

test("a field shows the amount that is billed once it loses focus", async ({ page }) => {
  await open(page);
  const row = page.locator(".iv-line").first();
  const qty = row.getByLabel(/^Qty/);
  await qty.fill("0.125");
  await expect(row.locator(".iv-line-foot span").first()).toHaveText("฿195");
  await row.getByLabel(/^Rate/).focus();
  await expect(qty).toHaveValue("0.13");
  await qty.fill("-4");
  await row.getByLabel(/^Rate/).focus();
  await expect(qty).toHaveValue("0");
});

test("a number too large to work with is not taken, and the line survives a reload", async ({
  page,
}) => {
  await open(page);
  const row = page.locator(".iv-line").first();
  await row.getByLabel(/^Rate/).fill("1e307");
  await expect(row.getByLabel(/^Rate/)).toHaveValue("1500");
  const lines = await page.locator(".iv-line").count();
  await page.reload();
  await ready(page);
  await expect(page.locator(".iv-line")).toHaveCount(lines);
  await expect(row.getByLabel(/^Rate/)).toHaveValue("1500");
});

test("opening a saved draft does not change a very large amount in it", async ({ page }) => {
  const draft = JSON.stringify({
    number: "INV-9",
    issued: "2026-12-10",
    from: "Me",
    to: "You",
    lines: [{ id: "1", desc: "Big", qty: 5000000000000, price: 2 }],
    vat: false,
    wht: 0,
  });
  await page.addInitScript((value) => {
    localStorage.setItem("invoice-generator-draft-v2", value);
  }, draft);
  await open(page);
  await expect(page.locator(".iv-line").getByLabel(/^Qty/)).toHaveValue("5000000000000");
  const stored = () => page.evaluate(() => localStorage.getItem("invoice-generator-draft-v2"));
  await expect.poll(async () => JSON.parse((await stored())!).lines[0].qty).toBe(5000000000000);
});
