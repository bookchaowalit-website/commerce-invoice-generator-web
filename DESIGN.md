# Invoice Generator — Ledger

**Identity (2026-12-11): a stationery ledger.** Ink navy on cool white, red and blue accounting rules,
square paper edges and every amount in a monospaced face, so the desk reads as a ledger pad, not a generic app.

The layout still uses the shared **App shell** (`app/app-shell.css`, `components/app-shell.tsx`, see
`APP-SHELL.md`; the copy stays byte-identical). `components/ledger-shell.tsx` is its top bar and footer in Thai and
English, with the language switch. `app/globals.css` overrides the `--as-*` token values after the
import and holds the ledger pieces (`.iv-*`).

- Fonts (`app/fonts.ts`): IBM Plex Sans (text), IBM Plex Mono (amounts, invoice number, date, quantities and rates),
  Noto Sans Thai (Thai text and the THB sign: the design floor requires a Noto Thai face).
- Palette, light / dark, with contrast:

| Token | Light | Dark | Contrast (light / dark) |
|---|---|---|---|
| `--as-bg` page | `#eef2f7` | `#0a1120` | |
| `--as-surface` sheets | `#ffffff` | `#111a2c` | |
| `--as-fg` ink navy | `#14213d` | `#e7ecf4` | 14.2 / 15.9 on bg |
| `--as-muted` | `#4a5874` | `#a2afc4` | 6.4 / 8.5 on bg |
| `--as-accent` links | `#1f4f99` | `#93b8f2` | 7.1 / 9.3 on bg |
| `--as-danger` Remove | `#b3202a` | `#ff8f86` | 5.9 / 8.6 on bg |
| `--as-button` (text `#fff` / `#0a1120`) | `#14213d` | `#e7ecf4` | 16.0 / 15.9 |
| `--as-field-line` input edges | `#74829a` | `#6f7f9c` | 3.9 / 4.3 on surface |
| `--iv-red` margin rule | `#c8373f` | `#e06a6f` | 5.2 / 5.4 (decorative) |
| `--iv-blue` ruled lines | `#7f9fcf` | `#5b7fb8` | decorative |

- Form cards are ledger sheets: a red double margin rule on the left, an uppercase title over a blue rule,
  blue rules between line items. The top bar ends in a navy rule over a thin red one.
- **Signature:** the invoice preview is a sheet torn off a pad: a zig-zag tear edge and a dotted perforation
  across the top, a red double margin rule, a hard offset shadow like the sheet under it, and a double rule
  over the total. All drawn in CSS with the theme tokens; print drops the edge and keeps white paper.

- Thai titles drop the wide letter-spacing, which pulls vowels and tone marks off their letters.
- Head: title, a short introduction that holds at every width and says this is not a tax invoice, and a Total due card that links to the preview
  (`#invoice`), so the total shows in the first screen on phones and desktops.
- Form cards: parties, dates and logo (a new draft is dated today), line items (each with its total and a 44px
  Remove, undoable for 6 seconds), tax (VAT, withholding tax),
  payment (PromptPay number) and notes. Under the preview: Copy invoice text and Print.
- Preview: sticky beside the form from 900px, under it on narrower screens; the date shows as "19 พ.ย. 2569" in Thai
  and "19 Nov 2026" in English. The QR is always black on white, in dark mode too.
- Print keeps only the invoice, tightened so every field and ten one-line items fit one A4 sheet.

The arithmetic lives in `lib/invoice.ts`. VAT and withholding lines are arithmetic aids, not a Thai tax invoice.
