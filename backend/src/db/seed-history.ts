import type { ActivityLog, Product, Sale, SaleLine, StockMovement, User } from "../lib/types.ts";
import { computeTotals, formatInvoiceNumber } from "../lib/invoice.ts";
import { createRandom } from "./seed-random.ts";

const DAY = 86_400_000;

interface HistoryInput {
  products: (Product & { id: number; popularity: number })[];
  users: (User & { id: number })[];
  days: number;
  now: number;
  timbre: number;
  prefix: string;
}

export interface HistoryOutput {
  sales: Omit<Sale, "id">[];
  movements: Omit<StockMovement, "id">[];
  activity: Omit<ActivityLog, "id">[];
  year: number;
  seq: number;
}

const HOUR_WEIGHTS: [number, number][] = [
  [8, 3], [9, 5], [10, 6], [11, 8], [12, 9], [13, 7], [14, 4], [15, 4],
  [16, 5], [17, 8], [18, 10], [19, 9], [20, 7], [21, 4],
];
const LINE_COUNT_WEIGHTS: [number, number][] = [[1, 30], [2, 28], [3, 20], [4, 12], [5, 6], [6, 4]];
const NOTES = [1000, 2000, 5000, 10000, 20000, 50000];

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function cashFor(total: number, r: () => number): number {
  if (r() < 0.25) return total; // exact change
  const note = NOTES.find((n) => n >= total);
  if (note) return note;
  return Math.ceil(total / 10000) * 10000;
}

export function generateHistory(input: HistoryInput): HistoryOutput {
  const rnd = createRandom(20260614);
  const { products, users, days, now, timbre, prefix } = input;
  const sellers = users.filter((u) => u.role === "seller");
  const admin = users.find((u) => u.role === "admin") ?? users[0]!;
  const morning = sellers[0] ?? admin;
  const evening = sellers[1] ?? morning;

  const sales: Omit<Sale, "id">[] = [];
  const movements: Omit<StockMovement, "id">[] = [];
  const activity: Omit<ActivityLog, "id">[] = [];
  let year = new Date(startOfDay(now - (days - 1) * DAY)).getFullYear();
  let seq = 0;

  const firstDay = startOfDay(now - (days - 1) * DAY);
  for (const p of products) {
    movements.push({
      productId: p.id,
      date: firstDay + 7 * 3_600_000,
      type: "initial",
      qty: p.stock + p.popularity * 40,
      reference: "Inventaire initial",
      userName: admin.displayName,
    });
  }
  activity.push({ date: firstDay + 7 * 3_600_000, userName: admin.displayName, action: "Inventaire", details: `${products.length} produits initialisés` });

  for (let d = days - 1; d >= 0; d--) {
    const dayStart = startOfDay(now - d * DAY);
    const date = new Date(dayStart);
    if (date.getFullYear() !== year) {
      year = date.getFullYear();
      seq = 0;
    }
    const weekday = date.getDay();
    const weekdayFactor = weekday === 0 ? 0.75 : weekday === 6 ? 1.25 : weekday === 5 ? 1.1 : 1;
    const trend = 0.85 + ((days - d) / days) * 0.3;
    const count = Math.round(rnd.int(16, 30) * weekdayFactor * trend);

    const times: number[] = [];
    for (let i = 0; i < count; i++) {
      const [hour] = rnd.pickWeighted(HOUR_WEIGHTS, (h) => h[1]);
      times.push(dayStart + hour * 3_600_000 + rnd.int(0, 3599) * 1000);
    }
    times.sort((a, b) => a - b);
    const dayTimes = d === 0 ? times.filter((t) => t <= now) : times;

    if (dayTimes.length > 0) {
      activity.push({ date: dayStart + 7.5 * 3_600_000, userName: morning.displayName, action: "Connexion", details: "Ouverture de caisse" });
      activity.push({ date: dayStart + 14.5 * 3_600_000, userName: evening.displayName, action: "Connexion", details: "Relève de caisse" });
    }

    let dayTotal = 0;
    for (const time of dayTimes) {
      const hour = new Date(time).getHours();
      const seller = rnd.next() < 0.08 ? admin : hour < 15 ? morning : evening;
      const [n] = rnd.pickWeighted(LINE_COUNT_WEIGHTS, (w) => w[1]);
      const chosen = new Set<number>();
      const lines: SaleLine[] = [];
      for (let i = 0; i < n; i++) {
        const p = rnd.pickWeighted(products, (x) => (chosen.has(x.id) ? 0.0001 : x.popularity));
        if (chosen.has(p.id)) continue;
        chosen.add(p.id);
        const bulky = p.popularity >= 9;
        const qty = bulky ? rnd.int(1, 4) : rnd.next() < 0.8 ? 1 : rnd.int(2, 3);
        const discountPct = rnd.next() < 0.04 ? (rnd.next() < 0.5 ? 5 : 10) : 0;
        lines.push({
          productId: p.id,
          barcode: p.barcode,
          name: p.name,
          nameAr: p.nameAr,
          categoryId: p.categoryId,
          qty,
          unitPrice: p.salePrice,
          discountPct,
          vatRate: p.vatRate,
          purchasePrice: p.purchasePrice,
          total: 0,
        });
      }
      const totals = computeTotals(lines, 0, timbre);
      lines.forEach((l, i) => (l.total = totals.lineTotals[i] ?? 0));
      const cash = rnd.next() < 0.78;
      const received = cash ? cashFor(totals.totalTTC, rnd.next) : totals.totalTTC;
      seq += 1;
      const number = formatInvoiceNumber(prefix, year, seq);
      const cancelled = rnd.next() < 0.008;
      sales.push({
        number,
        date: time,
        userId: seller.id,
        userName: seller.displayName,
        lines,
        itemsCount: lines.reduce((s, l) => s + l.qty, 0),
        gross: totals.gross,
        discountTotal: totals.discountTotal,
        globalDiscountPct: 0,
        totalHT: totals.totalHT,
        totalVAT: totals.totalVAT,
        vatBreakdown: totals.vatBreakdown,
        timbre: totals.timbre,
        totalTTC: totals.totalTTC,
        cost: totals.cost,
        paymentMethod: cash ? "cash" : "card",
        cashReceived: received,
        change: Math.max(0, received - totals.totalTTC),
        creditAmount: 0,
        status: cancelled ? "cancelled" : "paid",
        cancelledAt: cancelled ? time + 120_000 : undefined,
        cancelledBy: cancelled ? admin.displayName : undefined,
        cancelReason: cancelled ? "Erreur de saisie" : undefined,
      });
      for (const l of lines) {
        movements.push({ productId: l.productId, date: time, type: "sale", qty: -l.qty, reference: number, userName: seller.displayName });
        if (cancelled) {
          movements.push({ productId: l.productId, date: time + 120_000, type: "cancel", qty: l.qty, reference: number, userName: admin.displayName });
        }
      }
      if (cancelled) {
        activity.push({ date: time + 120_000, userName: admin.displayName, action: "Annulation facture", details: `${number} — Erreur de saisie` });
      } else {
        dayTotal += totals.totalTTC;
      }
    }

    if (d % 7 === 3) {
      const restockAt = dayStart + 8 * 3_600_000;
      const restocked = products.filter((p) => p.popularity >= 3);
      for (const p of restocked) {
        movements.push({ productId: p.id, date: restockAt, type: "restock", qty: p.popularity * 12, reference: `BL-${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}${String(date.getDate()).padStart(2, "0")}`, userName: admin.displayName });
      }
      activity.push({ date: restockAt, userName: admin.displayName, action: "Réception stock", details: `${restocked.length} produits réapprovisionnés` });
    }

    if (d > 0 && dayTimes.length > 0) {
      activity.push({ date: dayStart + 22 * 3_600_000, userName: evening.displayName, action: "Clôture de caisse", details: `${dayTimes.length} tickets — ${(dayTotal / 1000).toFixed(3).replace(".", ",")} DT` });
    }
  }

  return { sales, movements, activity, year, seq };
}
