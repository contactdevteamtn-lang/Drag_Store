import { logActivity, nextId, toCustomerBase, toPayment, tx, type CustomerDoc, type DB, type Tx } from "../db/database.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import { formatDT } from "../lib/invoice.ts";
import type { Customer, CustomerPayment, SessionUser } from "../lib/types.ts";

export interface CustomerInput {
  name: string;
  phone: string;
  note: string;
  creditLimit: number;
  active: boolean;
}

export interface CustomerSaleSummary {
  id: number;
  number: string;
  date: number;
  totalTTC: number;
  cashReceived: number;
  creditAmount: number;
  status: "paid" | "cancelled";
  userName: string;
}

export interface CustomerDetail {
  customer: Customer;
  sales: CustomerSaleSummary[];
  payments: CustomerPayment[];
}

interface CreditState {
  balance: number;
  unpaidSince: number | null;
  lastPaymentAt: number | null;
}

/**
 * Balance and age of the debt. Payments settle the oldest credit sales first (FIFO), so
 * `unpaidSince` is the date of the oldest credit sale that payments do not fully cover yet.
 * Cancelled sales never count.
 */
async function creditStates(db: DB, customerId?: number, t: Tx = {}): Promise<Map<number, CreditState>> {
  const only = customerId === undefined ? {} : { customerId };
  const debits = await db.sales
    .find(
      { ...only, paymentMethod: "credit", status: "paid", creditAmount: { $gt: 0 } },
      { projection: { customerId: 1, date: 1, creditAmount: 1 }, ...t },
    )
    .sort({ customerId: 1, date: 1, _id: 1 })
    .toArray();
  const paidRows = await db.payments
    .aggregate<{ _id: number; paid: number; last: number }>(
      [{ $match: only }, { $group: { _id: "$customerId", paid: { $sum: "$amount" }, last: { $max: "$date" } } }],
      t,
    )
    .toArray();

  const paid = new Map(paidRows.map((r) => [r._id, { left: r.paid, last: r.last }]));
  const out = new Map<number, CreditState>();
  for (const r of paidRows) out.set(r._id, { balance: -r.paid, unpaidSince: null, lastPaymentAt: r.last });
  for (const d of debits) {
    const id = d.customerId!;
    const state = out.get(id) ?? { balance: 0, unpaidSince: null, lastPaymentAt: null };
    state.balance += d.creditAmount;
    const p = paid.get(id) ?? { left: 0, last: 0 };
    if (p.left >= d.creditAmount) p.left -= d.creditAmount;
    else {
      p.left = 0;
      state.unpaidSince ??= d.date;
    }
    paid.set(id, p);
    out.set(id, state);
  }
  return out;
}

const EMPTY: CreditState = { balance: 0, unpaidSince: null, lastPaymentAt: null };

export async function listCustomers(db: DB): Promise<Customer[]> {
  const states = await creditStates(db);
  const docs = await db.customers.find().collation({ locale: "fr", strength: 1 }).sort({ name: 1 }).toArray();
  return docs.map((d) => ({ ...toCustomerBase(d), ...(states.get(d._id) ?? EMPTY) }));
}

export async function getCustomer(db: DB, id: number, t: Tx = {}): Promise<Customer | undefined> {
  const d = await db.customers.findOne({ _id: id }, t);
  if (!d) return undefined;
  return { ...toCustomerBase(d), ...((await creditStates(db, id, t)).get(id) ?? EMPTY) };
}

export async function getCustomerDetail(db: DB, id: number): Promise<CustomerDetail> {
  const customer = await getCustomer(db, id);
  if (!customer) throw notFound("Client introuvable");
  const sales = (
    await db.sales
      .find(
        { customerId: id },
        { projection: { number: 1, date: 1, totalTTC: 1, cashReceived: 1, creditAmount: 1, status: 1, userName: 1 } },
      )
      .sort({ date: -1, _id: -1 })
      .limit(200)
      .toArray()
  ).map((s) => ({
    id: s._id,
    number: s.number,
    date: s.date,
    totalTTC: s.totalTTC,
    cashReceived: s.cashReceived,
    creditAmount: s.creditAmount ?? 0,
    status: s.status,
    userName: s.userName,
  }));
  const payments = (await db.payments.find({ customerId: id }).sort({ date: -1, _id: -1 }).limit(200).toArray()).map(toPayment);
  return { customer, sales, payments };
}

export async function createCustomer(db: DB, data: CustomerInput, actor: SessionUser): Promise<Customer> {
  return tx(db, async (t) => {
    const now = Date.now();
    const doc: CustomerDoc = { _id: await nextId(db, "customers", t), ...data, createdAt: now };
    await db.customers.insertOne(doc, t);
    await logActivity(db, actor.displayName, "Client créé", data.name, now, t);
    return { ...toCustomerBase(doc), ...EMPTY };
  });
}

export async function updateCustomer(db: DB, id: number, data: CustomerInput, actor: SessionUser): Promise<Customer> {
  return tx(db, async (t) => {
    const r = await db.customers.updateOne({ _id: id }, { $set: { ...data } }, t);
    if (r.matchedCount === 0) throw notFound("Client introuvable");
    await logActivity(db, actor.displayName, "Client modifié", data.name, Date.now(), t);
    return (await getCustomer(db, id, t))!;
  });
}

/** Only customers without any sale or payment can be deleted; otherwise deactivate them. */
export async function deleteCustomer(db: DB, id: number, actor: SessionUser) {
  await tx(db, async (t) => {
    const c = await db.customers.findOne({ _id: id }, t);
    if (!c) throw notFound("Client introuvable");
    const used = (await db.sales.findOne({ customerId: id }, t)) ?? (await db.payments.findOne({ customerId: id }, t));
    if (used) throw conflict("CUSTOMER_HAS_HISTORY", "Ce client a un historique : désactivez-le plutôt que de le supprimer");
    await db.customers.deleteOne({ _id: id }, t);
    await logActivity(db, actor.displayName, "Client supprimé", c.name, Date.now(), t);
  });
}

export async function addPayment(
  db: DB,
  customerId: number,
  data: { amount: number; method: "cash" | "card"; note: string },
  actor: SessionUser,
): Promise<CustomerDetail> {
  await tx(db, async (t) => {
    const c = await getCustomer(db, customerId, t);
    if (!c) throw notFound("Client introuvable");
    if (c.balance <= 0) throw badRequest("NOTHING_DUE", "Ce client ne doit rien");
    if (data.amount > c.balance) throw badRequest("OVERPAYMENT", `Le montant dépasse le reste dû (${formatDT(c.balance)})`);
    const now = Date.now();
    await db.payments.insertOne(
      { _id: await nextId(db, "customerPayments", t), customerId, date: now, amount: data.amount, method: data.method, note: data.note, userName: actor.displayName },
      t,
    );
    await logActivity(db, actor.displayName, "Règlement crédit", `${c.name} — ${formatDT(data.amount)}`, now, t);
  });
  return getCustomerDetail(db, customerId);
}

export async function deletePayment(db: DB, customerId: number, paymentId: number, actor: SessionUser): Promise<CustomerDetail> {
  await tx(db, async (t) => {
    const p = await db.payments.findOneAndDelete({ _id: paymentId, customerId }, t);
    if (!p) throw notFound("Règlement introuvable");
    await logActivity(db, actor.displayName, "Règlement annulé", `Client #${customerId} — ${formatDT(p.amount)}`, Date.now(), t);
  });
  return getCustomerDetail(db, customerId);
}
