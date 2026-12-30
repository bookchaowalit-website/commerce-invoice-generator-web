# Invoice Generator — Product truth

> Inferred from the code and copy (no user interview). Checked against the portfolio card claims review
> (`portfolio-site-web/docs/audits/CARD-CLAIMS-REVIEW-2026-10.md`, row `invoice-generator`: "Card already matches
> lib/invoice.ts and app/page.tsx") on 2026-10-23.

## What it is

A client-only THB invoice draft desk with one autosaved draft and a live paper preview.

## Who it is for

A freelancer or small service business that wants to check invoice arithmetic (VAT, withholding) and print a clean
draft, and a portfolio visitor looking at a careful small tool.

## What works today

1. Edit sender, client, both addresses and tax IDs, invoice number, issue and due dates, notes, a logo (kept in the
   browser only) and any number of line items.
2. Totals round half-up to the satang; negative or non-numeric quantities and rates count as 0.
3. Optional VAT 7% and withholding tax at 1, 2, 3 or 5% of the pre-VAT subtotal; due = subtotal + VAT − withholding.
4. Copy the invoice as plain text (with feedback if the browser blocks the clipboard) or print / save as PDF.
5. One draft autosaves to `localStorage`; on load it is validated and older drafts are upgraded.
6. `/api/mcp` answers JSON-RPC (`initialize`, `ping`, `tools/list`, `tools/call`) with one honest `get_app_info` tool;
   unknown tools and methods return JSON-RPC errors.
7. Thai by default with an English switch; `<html lang>` follows it.
8. A PromptPay QR for the total due when a valid-looking mobile number or 13-digit ID is entered (EMVCo payload, tested
   against the specification's sample checksum). The merchant name, city and
   category fields are left out, and the number is not checked against a bank.
9. Front-end and server errors go to Sentry (no tracing; user and request fields are removed, free text is not searched) when `NEXT_PUBLIC_SENTRY_DSN` is set.

## What does not work (and must not be claimed)

- Not a Thai tax invoice, even with tax IDs filled in; VAT and withholding are arithmetic aids. The page and the invoice
  say so, and the page links to https://yaekchin.bookchaowalit.com for people who must issue one.
- One draft only; no invoice history or numbering sequence.
- No account, sharing, sync or e-mail. The QR only carries the payment details: the app takes no payment and cannot see one. Drafts are saved only in this browser; the app has no server of its own for them.

## Live URL and deploy state

- Live: https://invoice-generator.bookchaowalit.com (HTTP 200 on 2026-10-23).
- The Vercel project `bookchaowalit-invoice-generator-frontend` is Git-linked to this repository with production
  branch `main`, so a push to `main` starts a production deploy (production updates once the build succeeds) (verified 2026-11-28 via the Vercel API). Production was at `main` HEAD
  0e32276 on that date (last deploy made via Vercel Git). CI and the Vercel deploy run separately.
- `NEXT_PUBLIC_SENTRY_DSN` is set on the Vercel project (Sentry project `commerce-invoice-generator-web`, org
  `personal-yu0`); it takes effect on the next deploy.

## Boundaries

- Browser-only apart from the stateless `/api/mcp` route. No server storage, no personal data collected.
