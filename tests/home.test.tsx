import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import RootLayout from "@/app/layout";
import NotFound from "@/app/not-found";
import Home from "@/app/page";

describe("home page on the App shell", () => {
  it("renders the sample draft in Thai, the total up top and in the preview, the limits notice and the hub link", () => {
    const html = renderToString(<Home />);
    expect(html).toContain("ทำใบแจ้งหนี้ให้ยอดลงตัว");
    expect(html).toContain("ค่าที่ปรึกษา");
    expect(html).toContain("ค่าโฮสติ้ง");
    // 5 × 1,500 + 1 × 500 with no VAT or withholding tax, in the summary and on the paper.
    expect(html.match(/฿8,000/g)?.length).toBeGreaterThanOrEqual(2);
    expect(html).toContain('href="#invoice"');
    expect(html).toContain("ไม่ได้ทำให้เอกสารนี้เป็นใบกำกับภาษี");
    expect(html.split('id="invoice"')[1]).toContain("เอกสารนี้ไม่ใช่ใบกำกับภาษี");
    expect(html).toContain('href="https://yaekchin.bookchaowalit.com"');
    expect(html).toContain('href="https://bookchaowalit.com/"');
    expect(html).not.toMatch(/on the left|on the right/);
  });

  it("is sent as Thai, like the not-found page", () => {
    const html = renderToString(<RootLayout><NotFound /></RootLayout>);
    expect(html).toContain('<html lang="th"');
    expect(html).toContain("ไม่พบหน้านี้");
    expect(html).toContain('href="/"');
  });
});
