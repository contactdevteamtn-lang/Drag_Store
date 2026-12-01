import { getSettings, toProduct, type DB } from "../db/database.ts";
import type { Alert } from "../lib/types.ts";
import { listCustomers } from "./customers.ts";

const DAY = 86_400_000;

/**
 * Notifications shown in the top bar:
 * - out of stock (critical) and low stock (warning) for active products;
 * - customers whose unpaid credit is both high (>= creditAlertAmount) and old (unpaid for
 *   >= creditAlertDays). Thresholds are store settings.
 */
export async function computeAlerts(db: DB, now = Date.now()): Promise<Alert[]> {
  const alerts: Alert[] = [];
  const settings = await getSettings(db);

  const products = (
    await db.products
      .find({ active: true, $expr: { $or: [{ $lte: ["$stock", 0] }, { $lte: ["$stock", "$minStock"] }] } })
      .collation({ locale: "fr" })
      .sort({ stock: 1, name: 1 })
      .toArray()
  ).map(toProduct);
  for (const p of products) {
    const out = p.stock <= 0;
    alerts.push({
      id: `${out ? "out" : "low"}-${p.id}`,
      kind: out ? "out_of_stock" : "low_stock",
      severity: out ? "critical" : "warning",
      refId: p.id,
      title: p.name,
      value: p.stock,
      threshold: p.minStock,
    });
  }

  const minAge = settings.creditAlertDays * DAY;
  const credit = (await listCustomers(db))
    .filter((c) => c.balance > 0 && c.balance >= settings.creditAlertAmount && c.unpaidSince != null && now - c.unpaidSince >= minAge)
    .sort((a, b) => b.balance - a.balance);
  for (const c of credit) {
    alerts.push({
      id: `credit-${c.id}`,
      kind: "credit",
      severity: "critical",
      refId: c.id,
      title: c.name,
      value: c.balance,
      threshold: settings.creditAlertAmount,
      since: c.unpaidSince ?? undefined,
    });
  }

  // Critical first; within a severity keep the order above (credit, then stock by level).
  return alerts.sort((a, b) => (a.severity === b.severity ? 0 : a.severity === "critical" ? -1 : 1));
}
