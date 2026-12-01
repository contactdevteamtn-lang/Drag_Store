import type { TFunction } from "i18next";
import type { Sale } from "@/lib/types";

/** Amount in DT with a comma decimal separator (what French-locale Excel expects). */
const dt = (millimes: number) => (millimes / 1000).toFixed(3).replace(".", ",");

function cell(v: string | number) {
  const s = String(v);
  // Quote everything that could break a row, and neutralise spreadsheet formulas (CSV injection).
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return /[";\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

/** Accounting export of the listed sales: one row per invoice, ";" separated. */
export function salesToCsv(sales: Sale[], t: TFunction): string {
  const header = [
    t("invoices.number"),
    t("common.date"),
    t("invoices.seller"),
    t("customers.customer"),
    t("invoices.payment"),
    t("common.status"),
    t("common.items"),
    t("pos.subtotalHT"),
    t("pos.vat"),
    t("pos.discount"),
    t("pos.timbre"),
    t("pos.totalTTC"),
    t("payment.creditAmount"),
  ];
  const rows = sales.map((s) => {
    const d = new Date(s.date);
    return [
      s.number,
      `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`,
      s.userName,
      s.customerName ?? "",
      t(`payment.${s.paymentMethod}`),
      s.status === "paid" ? t("invoices.paid") : t("invoices.cancelled"),
      s.itemsCount,
      dt(s.totalHT),
      dt(s.totalVAT),
      dt(s.discountTotal),
      dt(s.timbre),
      dt(s.totalTTC),
      dt(s.creditAmount),
    ];
  });
  return [header, ...rows].map((r) => r.map(cell).join(";")).join("\r\n");
}

/** Downloads the CSV with a UTF-8 BOM so Excel shows accents and Arabic correctly. */
export function downloadSalesCsv(sales: Sale[], filename: string, t: TFunction) {
  const csv = salesToCsv(sales, t);
  const BOM = String.fromCharCode(0xfeff);
  const url = URL.createObjectURL(new Blob([BOM, csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
