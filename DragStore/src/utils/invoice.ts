import type { Millimes, VatLine, VatRate } from "@/lib/types";

// Preview maths for the till. The backend (backend/src/lib/invoice.ts) recomputes and stores the
// authoritative totals — keep both files in sync.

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
export function computeTotals(
  lines: PricedLine[],
  globalDiscountPct: number,
  timbre: Millimes,
): Totals {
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

export function computeChange(totalTTC: Millimes, received: Millimes): Millimes {
  return Math.max(0, received - totalTTC);
}

export function marginPct(purchaseHT: Millimes, saleTTC: Millimes, vatRate: VatRate): number {
  const saleHT = saleTTC / (1 + vatRate / 100);
  if (saleHT <= 0) return 0;
  return ((saleHT - purchaseHT) / saleHT) * 100;
}
