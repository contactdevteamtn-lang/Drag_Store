import type { Millimes, VatLine, VatRate } from "./types.ts";

// Keep in sync with DragStore-Pro/src/utils/invoice.ts (the till previews totals with the same maths;
// the server's result is the one that gets stored and printed).

export interface PricedLine {
  unitPrice: Millimes; // TTC
  qty: number;
  discountPct: number;
  vatRate: VatRate;
  purchasePrice: Millimes; // HT
}

export interface Totals {
  gross: Millimes;
  lineTotals: Millimes[];
  discountTotal: Millimes;
  netTTC: Millimes;
  totalHT: Millimes;
  totalVAT: Millimes;
  vatBreakdown: VatLine[];
  timbre: Millimes;
  totalTTC: Millimes;
  cost: Millimes;
  profit: Millimes;
}

const clampPct = (p: number) => Math.min(100, Math.max(0, Number.isFinite(p) ? p : 0));

/**
 * Prices are TTC (VAT included). Line discounts apply first, then the global discount.
 * HT and VAT are derived per VAT rate; the fiscal stamp (timbre) is added on top.
 */
export function computeTotals(lines: PricedLine[], globalDiscountPct: number, timbre: Millimes): Totals {
  const g = clampPct(globalDiscountPct);
  let gross = 0;
  let cost = 0;
  const byRate = new Map<VatRate, number>();
  const lineTotals = lines.map((l) => {
    const raw = l.unitPrice * l.qty;
    gross += raw;
    cost += l.purchasePrice * l.qty;
    const afterLine = raw * (1 - clampPct(l.discountPct) / 100);
    const net = Math.round(afterLine * (1 - g / 100));
    byRate.set(l.vatRate, (byRate.get(l.vatRate) ?? 0) + net);
    return net;
  });
  const netTTC = lineTotals.reduce((a, b) => a + b, 0);
  const vatBreakdown: VatLine[] = [...byRate.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([rate, ttc]) => {
      const base = Math.round(ttc / (1 + rate / 100));
      return { rate, base, amount: ttc - base };
    });
  const totalHT = vatBreakdown.reduce((a, v) => a + v.base, 0);
  const totalVAT = vatBreakdown.reduce((a, v) => a + v.amount, 0);
  const appliedTimbre = lines.length > 0 ? timbre : 0;
  return {
    gross,
    lineTotals,
    discountTotal: gross - netTTC,
    netTTC,
    totalHT,
    totalVAT,
    vatBreakdown,
    timbre: appliedTimbre,
    totalTTC: netTTC + appliedTimbre,
    cost,
    profit: totalHT - cost,
  };
}

/** FAC-2026-000001 */
export function formatInvoiceNumber(prefix: string, year: number, seq: number): string {
  return `${prefix}-${year}-${seq.toString().padStart(6, "0")}`;
}

export function formatDT(value: Millimes): string {
  return `${(value / 1000).toFixed(3).replace(".", ",")} DT`;
}

export function dinars(n: number): Millimes {
  return Math.round(n * 1000);
}

/** Check digit for the first 12 digits of an EAN-13 code. */
export function ean13CheckDigit(first12: string): number {
  if (!/^\d{12}$/.test(first12)) throw new Error("EAN-13 body must be 12 digits");
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const digit = Number(first12[i]);
    sum += i % 2 === 0 ? digit : digit * 3;
  }
  return (10 - (sum % 10)) % 10;
}

export function isValidEan13(code: string): boolean {
  if (!/^\d{13}$/.test(code)) return false;
  return ean13CheckDigit(code.slice(0, 12)) === Number(code[12]);
}

export function completeEan13(first12: string): string {
  return `${first12}${ean13CheckDigit(first12)}`;
}
