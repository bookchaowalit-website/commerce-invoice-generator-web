# 01 — Business process (As-Is / To-Be)

commerce-invoice-generator-web (Invoice Generator) คือโต๊ะร่างใบแจ้งหนี้ THB ฝั่ง client สำหรับฟรีแลนซ์หรือธุรกิจบริการขนาดเล็ก: แก้รายการ คำนวณ VAT/หัก ณ ที่จ่าย ดูตัวอย่างกระดาษ ก๊อปปี้ข้อความหรือพิมพ์ โดยเก็บร่างเดียวใน localStorage ไม่ใช่ใบกำกับภาษีตามกฎหมาย

Last reviewed: 2026-11-28 · commit `d3b026b`

## As-Is (จากโค้ดวันนี้)

```mermaid
flowchart TD
  OPEN["เปิดหน้าเว็บ (render ด้วยค่าเริ่มต้น)"] --> RESTORE["useStoredState: อ่าน localStorage หลัง mount"]
  RESTORE --> PARSE{"ร่างที่เก็บไว้ ผ่านการตรวจ/อัปเกรด?"}
  PARSE -->|"ไม่ผ่านหรือไม่มี"| DEFAULT["ใช้ร่างเริ่มต้น"]
  PARSE -->|"ผ่าน"| DRAFT["โหลดร่างเดิม"]
  DEFAULT --> EDIT["แก้ผู้ส่ง ลูกค้า ที่อยู่ เลขผู้เสียภาษี เลขที่ วันที่ออก วันครบกำหนด โลโก้ หมายเหตุ และรายการ (ลบรายการสุดท้ายได้: ร่างมี 0 รายการ แสดงสถานะว่าง กด เพิ่มรายการ เพื่อเริ่มใหม่)"]
  DRAFT --> EDIT
  EDIT --> CALC["invoiceTotals: ปริมาณ/ราคาติดลบหรือไม่ใช่ตัวเลข = 0, ปัดครึ่งขึ้นเป็นสตางค์"]
  CALC --> TAX["VAT 7% (ถ้าเปิด), หัก ณ ที่จ่าย 1/2/3/5% ของยอดก่อน VAT"]
  TAX --> PAPER["แสดงตัวอย่างกระดาษ: ยอดชำระ = ยอดก่อน VAT + VAT - หัก ณ ที่จ่าย"]
  PAPER --> QR["มีเลขพร้อมเพย์ที่รูปแบบถูกและยอดมากกว่า 0: วาด QR ตามยอดชำระ (lib/promptpay.ts)"]
  EDIT -->|"autosave"| SAVE["เขียน localStorage (storage เต็ม/ถูกบล็อก: ทำงานต่อในหน่วยความจำ)"]
  PAPER --> COPY["Copy เป็นข้อความ: clipboard (ถูกบล็อก: แจ้งผู้ใช้)"]
  PAPER --> PRINT["window.print: พิมพ์/บันทึก PDF ด้วย print stylesheet"]
  MCP["POST /api/mcp (lib/mcp.ts)"] --> INFO["tool เดียว get_app_info; request ที่มี id แต่ tool/method อื่นได้ JSON-RPC error; notification (ไม่มี id เช่น notifications/initialized) ได้ HTTP 202 ไม่มี body"]
```

Sources: `app/page.tsx`, `lib/invoice.ts`, `lib/use-stored-state.ts`, `lib/mcp.ts`, `app/api/mcp/route.ts`, `PRODUCT.md`, `docs/UPGRADE-PLAN.md`

ข้อเท็จจริงจากโค้ด/เอกสาร:

- ไม่มีบัญชี การส่งอีเมล การชำระเงิน หรือการส่งข้อมูลร่างออกจากเบราว์เซอร์ (ร่างอยู่ใน localStorage); ข้อยกเว้นเดียวคือรายงาน error ไป Sentry เมื่อตั้ง DSN; มีช่องเลขผู้เสียภาษีแต่ไม่ใช่ใบกำกับภาษี; QR พร้อมเพย์สร้างในเบราว์เซอร์ ไม่ตรวจกับธนาคาร
- error ฝั่งเว็บและ server ไป Sentry เมื่อมี `NEXT_PUBLIC_SENTRY_DSN` (`lib/sentry.ts`; `beforeSend` ลบ request, user, breadcrumbs, extra, contexts ที่ไม่อยู่ใน allowlist, tags.url, frame vars และตัด query string); `PRODUCT.md` ว่าตั้งบน Vercel แล้ว แต่ใช้ได้เมื่อ deploy ครั้งถัดไป [ต้องยืนยัน]
- CI (`ci.yml`) ไม่มีขั้น deploy; deploy แยกต่างหากผ่าน Vercel Git link ของ `main` (ตรวจ 2026-11-28, ดู G1); production = main HEAD 0e32276 (deploy ผ่าน Vercel Git)
- `roundSatang` ปัดที่ 15 หลักนัยสำคัญของยอดเป็นสตางค์ จึงเริ่มสูญเสียความละเอียดสตางค์ที่ประมาณ 1e13 บาท (เช่น 10,000,000,000,000.01 ได้ 10,000,000,000,000) ก่อนเพดานจำนวนเต็มของ JavaScript (`lib/invoice.ts`)

## To-Be (`docs/UPGRADE-PLAN.md` §Backlog)

```mermaid
flowchart TD
  OPEN["เปิดหน้าเว็บ"] --> RESTORE["อ่านหลายร่างจาก localStorage"]
  RESTORE --> EDIT["แก้ร่างที่เลือก (มีวันครบกำหนดและหมายเหตุ)"]
  EDIT --> CALC["invoiceTotals (จำกัดยอดหรือใช้สตางค์เป็นจำนวนเต็ม)"]
  CALC --> PAPER["ตัวอย่างกระดาษ"]
  EDIT -->|"autosave"| SAVE["เขียน localStorage หลายร่าง"]
  PAPER --> COPY["Copy ข้อความ"]
  PAPER --> PRINT["พิมพ์/บันทึก PDF"]
  SMOKE["Playwright smoke: แก้รายการ, copy, print view"] --> PAPER
```

Sources: `docs/UPGRADE-PLAN.md`

## Gap

| ID | As-Is → To-Be | Status | Owner | Evidence |
|---|---|---|---|---|
| G1 | Vercel Git link ชี้ repo ชื่อเก่า push `main` จึงไม่ deploy (deploy ด้วย CLI เท่านั้น) → owner เชื่อม Vercel Git กับ repo นี้ | done | owner | `PRODUCT.md` §Live URL and deploy state (owner action D9); Vercel API 2026-11-28: project `bookchaowalit-invoice-generator-frontend` Git link → `bookchaowalit-website/commerce-invoice-generator-web`, production branch `main` |
| G2 | เก็บร่างเดียว → หลายร่างที่บันทึกไว้ | todo | claude | `docs/UPGRADE-PLAN.md` §Backlog P1 |
| G3 | ไม่มี Playwright smoke test (แก้รายการ, copy, print view) → เพิ่ม | todo | claude | `docs/UPGRADE-PLAN.md` §Backlog P2 |
| G4 | ไม่มีกำหนดชำระ/เงื่อนไขการชำระ → เพิ่มฟิลด์วันครบกำหนดและหมายเหตุ | done | claude | `app/page.tsx`, `lib/invoice.ts` |
| G5 | ยอดตั้งแต่ ~1e13 บาทสูญเสียความละเอียดสตางค์ (ขอบเขตของ `roundSatang` 15 หลักนัยสำคัญ ไม่ใช่เพดานจำนวนเต็ม JS) → จำกัดอินพุตหรือใช้สตางค์จำนวนเต็ม | todo | claude | `docs/UPGRADE-PLAN.md` §Done pass 3 (backlog P2) |

## Open questions

- เรื่อง deploy ไม่มีคำถามค้าง: Vercel Git link ชี้ repo นี้ branch `main` (ตรวจ 2026-11-28) production = main HEAD 0e32276
