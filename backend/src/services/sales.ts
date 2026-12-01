import { getSettings, insertMovement, logActivity, nextId, toSale, tx, type DB, type SaleDoc } from "../db/database.ts";
import { badRequest, conflict, forbidden, notFound } from "../lib/errors.ts";
import { computeTotals, formatDT, formatInvoiceNumber } from "../lib/invoice.ts";
import type { PaymentMethod, Role, Sale, SaleLine, SessionUser } from "../lib/types.ts";
import { getCustomer } from "./customers.ts";
import { getProduct } from "./products.ts";

export interface CheckoutInput {
  lines: { productId: number; qty: number; discountPct: number }[];
  globalDiscountPct: number;
  paymentMethod: PaymentMethod;
  /** Cash handed over (cash) or down payment (credit). Ignored for card. */
  cashReceived: number;
  /** Required for credit sales. */
  customerId?: number | undefined;
}

/** Sellers do not see cost / purchase prices on sales either. */
export function redactSale(s: Sale, role: Role): Sale {
  if (role === "admin") return s;
  return { ...s, cost: 0, lines: s.lines.map((l) => ({ ...l, purchasePrice: 0 })) };
}

export async function listSales(db: DB, from: number, to: number): Promise<Sale[]> {
  return (await db.sales.find({ date: { $gte: from, $lte: to } }).sort({ date: -1, _id: -1 }).toArray()).map(toSale);
}

export async function getSale(db: DB, id: number): Promise<Sale | undefined> {
  const d = await db.sales.findOne({ _id: id });
  return d ? toSale(d) : undefined;
}

/** Atomically takes the next invoice number of the current year. */
async function nextInvoiceSeq(db: DB, year: number, t: { session?: import("mongodb").ClientSession }) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const same = await db.settings.findOneAndUpdate(
      { _id: "store", invoiceYear: year },
      { $inc: { invoiceSeq: 1 } },
      { returnDocument: "after", ...t },
    );
    if (same) return same.invoiceSeq;
    const reset = await db.settings.findOneAndUpdate(
      { _id: "store", invoiceYear: { $ne: year } },
      { $set: { invoiceYear: year, invoiceSeq: 1 } },
      { returnDocument: "after", ...t },
    );
    if (reset) return 1;
  }
  throw new Error("Could not allocate an invoice number");
}

/**
 * Checkout. The client only sends product ids, quantities and discounts: prices, VAT, cost and
 * totals are re-read / recomputed here so a tampered client cannot change what is charged.
 */
export async function createSale(db: DB, input: CheckoutInput, actor: SessionUser): Promise<Sale> {
  const seen = new Set<number>();
  for (const l of input.lines) {
    if (seen.has(l.productId)) throw badRequest("DUPLICATE_LINE", "Produit en double dans le panier");
    seen.add(l.productId);
  }

  return tx(db, async (t) => {
    const settings = await getSettings(db, t);

    if (actor.role === "seller") {
      const cap = settings.sellerMaxDiscountPct;
      if (input.globalDiscountPct > cap || input.lines.some((l) => l.discountPct > cap)) {
        throw forbidden(`Remise maximale autorisée pour un vendeur : ${cap} %`);
      }
    }

    const customer = input.customerId === undefined ? undefined : await getCustomer(db, input.customerId, t);
    if (input.customerId !== undefined && (!customer || !customer.active)) throw badRequest("UNKNOWN_CUSTOMER", "Client introuvable ou désactivé");
    if (input.paymentMethod === "credit" && !customer) throw badRequest("CUSTOMER_REQUIRED", "Choisissez le client pour une vente à crédit");

    const priced = [];
    for (const l of input.lines) {
      const p = await getProduct(db, l.productId, t);
      if (!p || !p.active) throw conflict("PRODUCT_UNAVAILABLE", `Produit indisponible (#${l.productId})`);
      if (p.stock < l.qty) throw conflict("INSUFFICIENT_STOCK", `Stock insuffisant : ${p.name} (${p.stock})`);
      priced.push({ product: p, qty: l.qty, discountPct: l.discountPct });
    }

    const totals = computeTotals(
      priced.map((x) => ({ unitPrice: x.product.salePrice, qty: x.qty, discountPct: x.discountPct, vatRate: x.product.vatRate, purchasePrice: x.product.purchasePrice })),
      input.globalDiscountPct,
      settings.applyTimbre ? settings.timbre : 0,
    );

    let received: number;
    let creditAmount = 0;
    if (input.paymentMethod === "credit") {
      // cashReceived is the down payment; the rest goes on the customer's account.
      received = input.cashReceived;
      if (received >= totals.totalTTC) throw badRequest("NOT_A_CREDIT", "L'acompte couvre tout le montant : encaissez en espèces");
      creditAmount = totals.totalTTC - received;
      const c = customer!;
      if (c.creditLimit > 0 && c.balance + creditAmount > c.creditLimit) {
        throw conflict("CREDIT_LIMIT_EXCEEDED", `Plafond de crédit dépassé pour ${c.name} : ${formatDT(c.balance)} dû, plafond ${formatDT(c.creditLimit)}`);
      }
    } else {
      received = input.paymentMethod === "cash" ? input.cashReceived : totals.totalTTC;
      if (received < totals.totalTTC) throw badRequest("INSUFFICIENT_PAYMENT", `Montant reçu insuffisant (${formatDT(totals.totalTTC)})`);
    }

    const now = Date.now();
    const lines: SaleLine[] = priced.map((x, i) => ({
      productId: x.product.id,
      barcode: x.product.barcode,
      name: x.product.name,
      nameAr: x.product.nameAr,
      categoryId: x.product.categoryId,
      qty: x.qty,
      unitPrice: x.product.salePrice,
      discountPct: x.discountPct,
      vatRate: x.product.vatRate,
      purchasePrice: x.product.purchasePrice,
      total: totals.lineTotals[i] ?? 0,
    }));

    // Guarded decrement: a concurrent sale on another till can never push stock below zero.
    // Without transactions (standalone MongoDB) the already-taken quantities are given back on failure.
    const taken: SaleLine[] = [];
    try {
      for (const l of lines) {
        const r = await db.products.updateOne({ _id: l.productId, stock: { $gte: l.qty } }, { $inc: { stock: -l.qty }, $set: { updatedAt: now } }, t);
        if (r.modifiedCount !== 1) throw conflict("INSUFFICIENT_STOCK", `Stock insuffisant : ${l.name}`);
        taken.push(l);
      }

      const year = new Date(now).getFullYear();
      const number = formatInvoiceNumber(settings.invoicePrefix, year, await nextInvoiceSeq(db, year, t));
      const doc: SaleDoc = {
        _id: await nextId(db, "sales", t),
        number,
        date: now,
        userId: actor.id,
        userName: actor.displayName,
        lines,
        itemsCount: lines.reduce((s, l) => s + l.qty, 0),
        gross: totals.gross,
        discountTotal: totals.discountTotal,
        globalDiscountPct: input.globalDiscountPct,
        totalHT: totals.totalHT,
        totalVAT: totals.totalVAT,
        vatBreakdown: totals.vatBreakdown,
        timbre: totals.timbre,
        totalTTC: totals.totalTTC,
        cost: totals.cost,
        paymentMethod: input.paymentMethod,
        cashReceived: received,
        change: input.paymentMethod === "credit" ? 0 : Math.max(0, received - totals.totalTTC),
        creditAmount,
        customerId: customer?.id,
        customerName: customer?.name,
        status: "paid",
      };
      await db.sales.insertOne(doc, t);
      for (const l of lines) {
        await insertMovement(db, { productId: l.productId, date: now, type: "sale", qty: -l.qty, reference: number, userName: actor.displayName }, t);
      }
      await logActivity(
        db,
        actor.displayName,
        input.paymentMethod === "credit" ? "Vente à crédit" : "Vente",
        `${number} — ${formatDT(totals.totalTTC)}${customer ? ` — ${customer.name}` : ""}`,
        now,
        t,
      );
      return toSale(doc);
    } catch (e) {
      if (!t.session) {
        for (const l of taken) await db.products.updateOne({ _id: l.productId }, { $inc: { stock: l.qty } });
      }
      throw e;
    }
  });
}

export async function cancelSale(db: DB, saleId: number, reason: string, actor: SessionUser): Promise<Sale> {
  return tx(db, async (t) => {
    const now = Date.now();
    // Flip the status first and only if it is still "paid": two admins cannot cancel twice.
    const sale = await db.sales.findOneAndUpdate(
      { _id: saleId, status: "paid" },
      { $set: { status: "cancelled", cancelledAt: now, cancelledBy: actor.displayName, cancelReason: reason } },
      { returnDocument: "after", ...t },
    );
    if (!sale) {
      if (await db.sales.findOne({ _id: saleId }, t)) throw conflict("ALREADY_CANCELLED", "Facture déjà annulée");
      throw notFound("Facture introuvable");
    }
    for (const l of sale.lines) {
      await db.products.updateOne({ _id: l.productId }, { $inc: { stock: l.qty }, $set: { updatedAt: now } }, t); // no-op if deleted since
      await insertMovement(db, { productId: l.productId, date: now, type: "cancel", qty: l.qty, reference: sale.number, userName: actor.displayName }, t);
    }
    await logActivity(db, actor.displayName, "Annulation facture", `${sale.number} — ${reason}`, now, t);
    return toSale(sale);
  });
}
