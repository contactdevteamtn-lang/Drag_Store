import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { PALETTES, resolveHues, resolveTheme } from "@/lib/appearance";
import { BARCODE_RE, emitScan, pushScanHandler } from "@/lib/scan-bus";
import { salesToCsv } from "@/features/invoices/export-csv";
import type { Sale } from "@/lib/types";

describe("scan bus", () => {
  const cleanups: (() => void)[] = [];
  afterEach(() => cleanups.splice(0).forEach((c) => c()));

  it("delivers a scan only to the most recent consumer (e.g. the product form over the till)", () => {
    const till = vi.fn();
    const form = vi.fn();
    cleanups.push(pushScanHandler(till));
    const closeForm = pushScanHandler(form);
    emitScan("6196001001012", "hid");
    expect(form).toHaveBeenCalledWith("6196001001012", "hid");
    expect(till).not.toHaveBeenCalled();
    closeForm();
    emitScan(" 6196001001012 ", "phone");
    expect(till).toHaveBeenCalledWith("6196001001012", "phone");
  });

  it("ignores anything that is not a barcode", () => {
    const fn = vi.fn();
    cleanups.push(pushScanHandler(fn));
    expect(emitScan("12", "manual")).toBe(false);
    expect(emitScan("<script>", "phone")).toBe(false);
    expect(fn).not.toHaveBeenCalled();
    expect(BARCODE_RE.test("ABC123456")).toBe(true);
  });
});

describe("appearance", () => {
  it("uses the preset hues, or the custom ones", () => {
    const med = PALETTES[0]!;
    expect(resolveHues({ palette: med.id, brandHue: 1, accentHue: 2 })).toEqual({
      brand: med.brand,
      accent: med.accent,
    });
    expect(resolveHues({ palette: "custom", brandHue: 140, accentHue: 30 })).toEqual({
      brand: 140,
      accent: 30,
    });
  });
  it("resolves the system theme from the OS preference", () => {
    expect(resolveTheme("system")).toBe("light"); // matchMedia mocked to false in setup
    expect(resolveTheme("dark")).toBe("dark");
  });
});

describe("CSV export", () => {
  const sale = {
    number: "FAC-2026-000001",
    date: new Date(2026, 10, 30, 9, 5).getTime(),
    userName: '=HYPERLINK("http://x")',
    customerName: "Café; El Wafa",
    paymentMethod: "credit",
    status: "paid",
    itemsCount: 2,
    totalHT: 1000,
    totalVAT: 190,
    discountTotal: 0,
    timbre: 1000,
    totalTTC: 2190,
    creditAmount: 2190,
  } as Sale;

  it("uses ; separators, comma decimals and escapes formulas and separators", () => {
    const csv = salesToCsv([sale], i18n.t.bind(i18n));
    const row = csv.split("\r\n")[1]!;
    expect(row.startsWith("FAC-2026-000001;2026-11-30 09:05;")).toBe(true);
    expect(row).toContain(`"'=HYPERLINK(""http://x"")"`);
    expect(row).toContain('"Café; El Wafa"');
    expect(row.endsWith("2,190;2,190")).toBe(true);
  });
});
