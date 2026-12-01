import { describe, expect, it } from "vitest";
import { formatTND, parseTND } from "@/utils/currency";
import { completeEan13, ean13CheckDigit, isValidEan13 } from "@/utils/ean13";
import { computeChange, computeTotals, formatInvoiceNumber } from "@/utils/invoice";

describe("currency (millimes)", () => {
  it("formats 1250 millimes as 1,250 DT in French", () => {
    expect(formatTND(1250, "fr")).toBe("1,250 DT");
  });
  it("formats with the Arabic dinar symbol", () => {
    expect(formatTND(1250, "ar")).toBe("1,250 د.ت");
  });
  it("parses 1,5 as 1500 millimes", () => {
    expect(parseTND("1,5")).toBe(1500);
  });
});

describe("EAN-13", () => {
  it("computes the check digit", () => {
    expect(ean13CheckDigit("400638133393")).toBe(1);
  });
  it("validates a completed Tunisian 619 code", () => {
    expect(isValidEan13(completeEan13("619600100101"))).toBe(true);
  });
  it("rejects a wrong check digit", () => {
    expect(isValidEan13("4006381333932")).toBe(false);
  });
});

describe("invoice totals", () => {
  it("adds the 1,000 DT fiscal stamp on top of the TTC total", () => {
    const t = computeTotals(
      [{ unitPrice: 2200, qty: 1, discountPct: 0, vatRate: 19, purchasePrice: 1500 }],
      0,
      1000,
    );
    expect(t.totalTTC).toBe(3200);
    expect(t.timbre).toBe(1000);
  });
  it("splits a 19% TTC price into HT and VAT", () => {
    const t = computeTotals(
      [{ unitPrice: 1190, qty: 1, discountPct: 0, vatRate: 19, purchasePrice: 0 }],
      0,
      0,
    );
    expect(t.totalHT).toBe(1000);
    expect(t.totalVAT).toBe(190);
  });
  it("applies a line discount before computing VAT", () => {
    const t = computeTotals(
      [{ unitPrice: 1000, qty: 2, discountPct: 10, vatRate: 0, purchasePrice: 0 }],
      0,
      0,
    );
    expect(t.netTTC).toBe(1800);
    expect(t.discountTotal).toBe(200);
  });
  it("has no stamp on an empty cart", () => {
    expect(computeTotals([], 0, 1000).totalTTC).toBe(0);
  });
  it("numbers invoices as FAC-2026-000001", () => {
    expect(formatInvoiceNumber("FAC", 2026, 1)).toBe("FAC-2026-000001");
  });
  it("gives 6,800 DT change on a 20 DT note for 13,200 DT", () => {
    expect(computeChange(13200, 20000)).toBe(6800);
  });
});
