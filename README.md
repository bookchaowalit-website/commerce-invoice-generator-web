# Invoice Generator

A browser-only THB invoice draft desk, in Thai with an English switch: edit sender, client, addresses, tax IDs, dates,
logo, notes and line items, and the paper preview beside the form shows live totals with optional 7% VAT and
withholding tax, and a PromptPay QR for the total due. One draft is autosaved in
`localStorage`. It is not a Thai tax invoice and has no account or sharing, and it takes no payment itself.

Live: https://invoice-generator.bookchaowalit.com (Vercel project Git-linked to `main`, a push to `main` starts a deploy; see `PRODUCT.md`).

## What it does

- Line items with quantity and rate; negative or non-numeric input counts as 0; amounts round half-up to the satang.
- Optional VAT 7% and withholding tax (1/2/3/5% of the pre-VAT subtotal); due = subtotal + VAT − withholding.
- Thai by default, English by the switch in the top bar; `<html lang>`, dates (Buddhist or Common Era) and the printed
  invoice follow the choice, which is remembered in the browser.
- Optional address and tax ID for both sides, due date, notes and a logo. The logo is shrunk in the browser and kept in
  `localStorage`, never uploaded.
- Optional PromptPay QR (EMVCo tags and checksum, without the merchant name, city and category fields) for the total due, from a Thai mobile number or a 13-digit ID. The number is
  checked for its shape and check digit only, not against a bank, so scan it and check the payee name first.
- Copy the invoice as plain text, or print / save as PDF (the print view shows only the invoice paper, on A4).
- The stored draft is validated on load (bad JSON, missing fields or duplicate line ids are dropped or repaired).

## What it does not do

- No tax-invoice format (the page says so and links to https://yaekchin.bookchaowalit.com for that), no multiple
  drafts, no account, no sync, no check that a payment arrived.

## Run

```bash
npm ci
npm run dev
```

## Checks

```bash
npm test           # Vitest: invoice maths, PromptPay payload, languages, MCP handler + route, site/robots/sitemap, home render, Sentry scrubbing
npm run lint
npm run typecheck
npm run build
```

CI (`.github/workflows/ci.yml`) runs the shared Node workflow (with a line-coverage gate) and the shared security
scan on every push and PR to `main`.

## Configuration

- `NEXT_PUBLIC_SITE_URL` (optional): canonical origin for metadata, `/sitemap.xml`, `/robots.txt` and the MCP app
  info. Defaults to `https://invoice-generator.bookchaowalit.com`; must be an absolute http(s) URL.
- `NEXT_PUBLIC_SENTRY_DSN` (optional): turns on error reporting; unset means Sentry is off.

## Code map

- `lib/invoice.ts`: totals, rounding, VAT/withholding, text export and stored-draft parsing (used by the page).
- `lib/text.ts`: every word on the page, Thai and English.
- `lib/promptpay.ts` + `components/qr-code.tsx`: PromptPay payload with its checksum, drawn as SVG (`qrcode-generator`).
- `lib/logo.ts`: shrinks and validates the logo.
- `lib/use-stored-state.ts`: state mirrored to `localStorage`, read after mount.
- `lib/mcp.ts` + `app/api/mcp/route.ts`: JSON-RPC endpoint with one `get_app_info` tool (static app descriptor; the
  drafts live only in the visitor's browser, so there is nothing else to serve).
- `lib/site.ts`: canonical URL, robots and sitemap.
- `lib/sentry.ts` + `instrumentation*.ts`: error reporting to Sentry, errors only, personal data stripped.
- `/more-projects` redirects (308) to https://bookchaowalit.com/ (`next.config.ts`).
