/**
 * PromptPay QR payload (EMVCo Merchant-Presented Mode, Thai credit-transfer template). Everything is worked out in
 * the browser from what the user typed. It is the common person-to-person layout, which leaves out EMVCo's merchant
 * fields (52 category, 59 name, 60 city): a name typed here would be unverified, and the bank app looks up the real one; nothing is sent to a bank or checked against the PromptPay registry.
 */
const PROMPTPAY_AID = "A000000677010111";
/** EMVCo gives the amount (tag 54) at most 13 characters, decimals included. */
const MAX_AMOUNT = 9999999999.99;

/** CRC-16/CCITT-FALSE over the UTF-8 bytes, as EMVCo tag 63 asks: poly 0x1021, start 0xFFFF, four upper-case hex digits. */
export function crc16(text: string): string {
  let crc = 0xffff;
  for (const byte of new TextEncoder().encode(text)) {
    crc ^= byte << 8;
    for (let bit = 0; bit < 8; bit += 1) crc = ((crc & 0x8000 ? (crc << 1) ^ 0x1021 : crc << 1) & 0xffff);
  }
  return crc.toString(16).toUpperCase().padStart(4, "0");
}

/** One EMVCo data object: two-digit tag, two-digit length, value (ASCII only here). */
const field = (tag: string, value: string) => tag + String(value.length).padStart(2, "0") + value;

/** The last digit of a Thai 13-digit ID (person or company) is a mod-11 check digit, so most typing slips are caught. */
function hasValidCheckDigit(id: string): boolean {
  const sum = [...id.slice(0, 12)].reduce((total, digit, index) => total + Number(digit) * (13 - index), 0);
  return (11 - (sum % 11)) % 10 === Number(id[12]);
}

/**
 * The account field for a Thai mobile number (06, 08 or 09 and 8 digits, or the same with +66; 060 is internet calling and
 * 067 to 069 are for machines) or
 * a 13-digit ID; null for anything else. A leading + stays, so a foreign number is never read as an ID.
 */
function accountField(id: string): string | null {
  const digits = id.replace(/[\s().-]/g, "");
  const mobile = /^(?:0|\+?66)((?:6[1-6]|[89]\d)\d{7})$/.exec(digits);
  if (mobile) return field("01", `0066${mobile[1]}`);
  if (/^\d{13}$/.test(digits) && hasValidCheckDigit(digits)) return field("02", digits);
  return null;
}

export function isPromptPayId(id: string): boolean {
  return accountField(id) !== null;
}

/** The text inside the QR for this amount in baht, or null when the ID or the amount cannot make a valid one. */
export function promptPayPayload(id: string, amount: number): string | null {
  const account = accountField(id);
  if (!account || !(amount >= 0.01 && amount <= MAX_AMOUNT)) return null;
  const body = [
    field("00", "01"), // payload format
    field("01", "12"), // dynamic: made for one amount
    field("29", field("00", PROMPTPAY_AID) + account),
    field("58", "TH"),
    field("53", "764"), // THB
    field("54", amount.toFixed(2)),
    "6304", // the checksum covers its own tag and length
  ].join("");
  return body + crc16(body);
}
