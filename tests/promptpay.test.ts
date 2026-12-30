import { describe, expect, it } from "vitest";
import { crc16, isPromptPayId, promptPayPayload } from "@/lib/promptpay";

// Every number here is made up: zeros or repeated digits.
const PHONE = "0800000000";
const TAX_ID = "1111111111119";

/** Reads EMVCo tag-length-value text back into a map, failing on a length that does not fit. */
function readFields(text: string): Record<string, string> {
  const fields: Record<string, string> = {};
  for (let at = 0; at < text.length; ) {
    const length = Number(text.slice(at + 2, at + 4));
    const value = text.slice(at + 4, at + 4 + length);
    expect(value).toHaveLength(length);
    fields[text.slice(at, at + 2)] = value;
    at += 4 + length;
  }
  return fields;
}

describe("EMVCo checksum", () => {
  it("matches the CRC-16/CCITT-FALSE check value", () => {
    expect(crc16("123456789")).toBe("29B1");
  });

  it("matches the sample code in the EMVCo Merchant-Presented Mode specification", () => {
    const sample = "00020101021229300012D156000000000510A93FO3230Q31280012D15600000001030812345678520441115802CN5914BEST TRANSPORT6007BEIJING64200002ZH0104最佳运输0202北京540523.7253031565502016233030412340603***0708A60086670902ME91320016A0112233449988770708123456786304A13A";
    expect(crc16(sample.slice(0, -4))).toBe(sample.slice(-4));
  });
});

describe("promptPayPayload", () => {
  it("lays a mobile number and an amount out like the known PromptPay code", () => {
    const known = "00020101021229370016A000000677010111011300660000000005802TH530376454044.226304E469";
    expect(crc16(known.slice(0, -4))).toBe(known.slice(-4));
    const body = known.slice(0, -4).replace("0066000000000", "0066800000000");
    expect(promptPayPayload("080-000-0000", 4.22)).toBe(body + crc16(body));
  });

  it("holds the EMVCo fields: version, dynamic, PromptPay account, THB, amount, country, checksum last", () => {
    const payload = promptPayPayload(TAX_ID, 10400)!;
    const fields = readFields(payload);
    expect(fields).toMatchObject({ "00": "01", "01": "12", "53": "764", "54": "10400.00", "58": "TH" });
    expect(readFields(fields["29"])).toEqual({ "00": "A000000677010111", "02": TAX_ID });
    expect(payload.startsWith("000201")).toBe(true);
    expect(payload.slice(-8)).toBe(`6304${crc16(payload.slice(0, -4))}`);
  });

  it("reads a number with separators or +66 as the same account", () => {
    expect(promptPayPayload("+66 80 000 0000", 1)).toBe(promptPayPayload(PHONE, 1));
    expect(isPromptPayId("0610000000")).toBe(true);
  });

  it("makes no code for a number that is not a Thai mobile, a mistyped 13-digit ID, or an amount EMVCo cannot hold", () => {
    for (const id of ["", "12345", "1111111111118", "08000000000", "0000000000", "0200000000", "+66 20 000 0000", "0600000000", "0670000000", "0680000000", "0690000000", "+66 60 000 0000", `+${TAX_ID}`, "+55 11 90000-0004", "abc"]) {
      expect(isPromptPayId(id)).toBe(false);
      expect(promptPayPayload(id, 100)).toBeNull();
    }
    for (const amount of [0, 0.001, -5, Number.NaN, Number.POSITIVE_INFINITY, 1e10, 1e21]) expect(promptPayPayload(PHONE, amount)).toBeNull();
    expect(promptPayPayload(PHONE, 9999999999.99)).toContain("54139999999999.99");
  });
});
