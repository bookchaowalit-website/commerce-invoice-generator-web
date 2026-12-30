# Requirements and acceptance criteria: commerce-invoice-generator-web

What this app must do, and how to see that it does. Taken on 2026-12-31 from `PRODUCT.md` and from the behaviour that the
code and tests already hold; it adds no new promise. A named test checks the main part of its criterion, not every word of it. What the app is, for whom and what it must not claim: `PRODUCT.md`.

## Acceptance criteria

### AC-01 Totals add up

- **Given / when:** A user types lines with ordinary amounts (line totals up to about a hundred million baht) and picks VAT and a withholding rate.
- **Then:** Amounts are rounded half-up to the satang. VAT is 7% and withholding is 1, 2, 3 or 5% of the pre-VAT subtotal. Due is subtotal plus VAT minus withholding.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "money arithmetic matches a hand calculation across tax choices"
  - `tests/invoice.test.ts`: "adds 7% VAT and withholds on the pre-VAT subtotal"
  - `tests/invoice.test.ts`: "rounds half a satang up even when the float sits just below .5"

### AC-02 Wrong input

- **Given / when:** A quantity or rate is negative, empty or far too large, or a name is left empty.
- **Then:** Negative and empty values count as 0. A number too large to work with is not taken. The page shows a placeholder for a missing name and keeps working.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "wrong input never breaks the totals"
  - `e2e/invoice.e2e.ts`: "a number too large to work with is not taken, and the line survives a reload"
  - `tests/invoice.test.ts`: "coerces invalid or negative input to zero"

### AC-03 Lines and Undo

- **Given / when:** A user adds and removes lines.
- **Then:** The invoice follows. Removed lines can be brought back with Undo, several at once. With no lines the page says so and the total is 0.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "lines: add, remove, undo, none left, and keyboard only"
  - `tests/home-interaction.test.tsx`: "consecutive removes restore together with one Undo"

### AC-04 Draft is kept

- **Given / when:** A user reloads the page, or the saved data is damaged, old or cannot be written.
- **Then:** The draft comes back after a reload and older drafts are upgraded. Saved data that cannot be read gives a working sample invoice; in a readable draft, lines of the wrong shape are dropped and the rest is kept. When storage is full the typed values still show.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "a typed invoice adds up, survives a reload and prints what the screen shows"
  - `e2e/invoice.e2e.ts`: "damaged or full storage leaves a working invoice"
  - `tests/invoice.test.ts`: "upgrades older drafts and drops malformed lines"

### AC-05 Copy and print

- **Given / when:** A user presses Copy invoice text or prints.
- **Then:** The copied text carries the same totals as the screen. Print view hides the form and keeps the invoice. A blocked clipboard is reported.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "a typed invoice adds up, survives a reload and prints what the screen shows"
  - `e2e/invoice.e2e.ts`: "a blocked clipboard is reported"
  - `tests/home-interaction.test.tsx`: "copies the text, reports a blocked clipboard, and prints"

### AC-06 PromptPay QR

- **Given / when:** A user enters a PromptPay mobile number or 13-digit ID.
- **Then:** A QR for the total due is drawn only when the number passes the format check and the total can be put in the code. Nothing is checked with a bank and no payment is taken.
- **Checked by:**
  - `tests/home-interaction.test.tsx`: "draws a PromptPay QR for the net total only when the number and the total are usable"
  - `tests/promptpay.test.ts`: "makes no code for a number that is not a Thai mobile, a mistyped 13-digit ID, or an amount EMVCo cannot hold"
  - `tests/promptpay.test.ts`: "holds the EMVCo fields: version, dynamic, PromptPay account, THB, amount, country, checksum last"
- **Not caught by a test:** that a banking app reads the QR. Scan one by hand.

### AC-07 Data stays in the browser

- **Given / when:** A user fills in the invoice and picks a logo.
- **Then:** The draft and logo are saved in this browser's storage; the app has no server store for them. The logo is shrunk in the browser and picking it sends no request. Unsupported files are refused.
- **Checked by:**
  - `tests/home-interaction.test.tsx`: "shrinks the picked image, keeps it in this browser only, and removes it"
  - `tests/home-interaction.test.tsx`: "refuses files that are not a supported image, and stored values that are not a PNG"
- **Not caught by a test:** a request that sends the draft itself. Check the network tab in the review.

### AC-08 Not a tax invoice

- **Given / when:** A user reads the page or copies the invoice, with or without tax IDs.
- **Then:** The page and the invoice say it is not a tax invoice, and the page links to Yaekchin for people who must issue one.
- **Checked by:**
  - `tests/home.test.tsx`: "renders the sample draft in Thai, the total up top and in the preview, the limits notice and the hub link"
  - `tests/invoice.test.ts`: "writes every filled-in field in Thai, with Buddhist-era dates"

### AC-09 Thai and English

- **Given / when:** A visitor switches the language.
- **Then:** The page starts in Thai. The switch changes the text, `<html lang>`, the title and the untouched sample. Text the user edited stays as typed.
- **Checked by:**
  - `tests/home-interaction.test.tsx`: "starts in Thai, and the switch changes the page, <html lang>, the title and the untouched sample"
  - `tests/home-interaction.test.tsx`: "leaves a draft the user has edited as typed when the language changes"

### AC-10 Unknown address

- **Given / when:** A visitor opens an address that does not exist.
- **Then:** The answer is a 404 page in Thai with a link back to the invoice.
- **Checked by:**
  - `e2e/invoice.e2e.ts`: "security headers, and a real 404 page"
  - `tests/home.test.tsx`: "is sent as Thai, like the not-found page"

### AC-11 Error reports

- **Given / when:** Something fails in the browser or on the server.
- **Then:** With no Sentry address nothing is sent. User, request data, breadcrumbs and extra context are removed from each error, and query strings of addresses in its text are cut. Free text is not searched for personal data. The SDK's own session and delivery reports do not pass this filter.
- **Checked by:**
  - `tests/sentry.test.ts`: "Sentry stays disabled when no DSN is configured"
  - `tests/sentry.test.ts`: "scrubEvent drops request data, user, breadcrumbs and extra context"
  - `tests/sentry.test.ts`: "strips queries from the top-level message, logentry and fingerprint of a thrown string"
  - `tests/sentry.test.ts`: "strips query strings from URLs in the exception message, frames and debug images"

### AC-12 Keyboard

- **Given / when:** A user removes and adds lines with the keyboard.
- **Then:** A keyboard removal moves focus to Undo. Undo returns focus to the restored line, and Escape closes the message and moves focus to a nearby line or Add line. Enter on Add line adds a line.
- **Checked by:**
  - `tests/home-interaction.test.tsx`: "keyboard remove focuses Undo; Undo focuses the restored line, Escape the next one"
  - `e2e/invoice.e2e.ts`: "lines: add, remove, undo, none left, and keyboard only"
- **Not caught by a test:** the Tab order through the whole form.

## Done when

1. `npm run lint`, `npm run typecheck` and `npm test` pass, and so does CI on the pull request.
2. Every criterion above still holds. A change of behaviour changes its criterion and its test in the same pull request.
3. After the merge the live address in `PRODUCT.md` answers 200 and shows the change.
