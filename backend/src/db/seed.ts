import type { Config } from "../config.ts";
import { completeEan13, dinars } from "../lib/invoice.ts";
import { hashSecret } from "../lib/password.ts";
import type { Product, Sale, User } from "../lib/types.ts";
import { logActivity, type CustomerDoc, type DB, type ProductDoc, type SettingsDoc, type UserDoc } from "./database.ts";
import { SEED_CATEGORIES, SEED_CUSTOMERS, SEED_PRODUCTS, SEED_STORE, SEED_USERS } from "./seed-catalog.ts";
import { generateHistory } from "./seed-history.ts";
import { createRandom } from "./seed-random.ts";

const HISTORY_DAYS = 90;
const DAY = 86_400_000;

export async function isEmpty(db: DB): Promise<boolean> {
  return (await db.settings.countDocuments({ _id: "store" })) === 0;
}

/** Called at boot: initialises an empty database according to the config. */
export async function ensureInitialData(db: DB, config: Config, log: (msg: string) => void = console.log): Promise<void> {
  if (!(await isEmpty(db))) return;
  if (config.seedDemo) {
    await seedDemo(db);
    log("[seed] Demo data created. Demo logins: admin / admin123, sellers PIN 1234 and 5678 — do NOT use in production.");
    return;
  }
  if (config.adminPassword.length < 10) {
    throw new Error("Empty database: set ADMIN_PASSWORD (min. 10 characters) or SEED_DEMO=true to initialise the store.");
  }
  await seedEmptyStore(db, config.adminUsername, config.adminPassword);
  log(`[seed] Empty store created with admin account "${config.adminUsername}". Change the store details in Settings.`);
}

async function insertCategories(db: DB) {
  await db.categories.insertMany(SEED_CATEGORIES.map((c, order) => ({ _id: c.id, name: c.name, nameAr: c.nameAr, hue: c.hue, icon: c.icon, order })));
}

function settingsDoc(s: Omit<SettingsDoc, "_id" | "applyTimbre" | "invoicePrefix" | "sellerMaxDiscountPct" | "creditAlertAmount" | "creditAlertDays">): SettingsDoc {
  return { _id: "store", ...s, applyTimbre: true, invoicePrefix: "FAC", sellerMaxDiscountPct: 10, creditAlertAmount: 200_000, creditAlertDays: 30 };
}

async function clearAll(db: DB) {
  for (const col of Object.values(db.all)) await (col as unknown as { deleteMany: (f: object) => Promise<unknown> }).deleteMany({});
  await db.sessions.deleteMany({});
}

async function setCounter(db: DB, name: string, seq: number) {
  await db.counters.updateOne({ _id: name }, { $set: { seq } }, { upsert: true });
}

export async function seedEmptyStore(db: DB, username: string, password: string): Promise<void> {
  const now = Date.now();
  const secretHash = await hashSecret(password);
  await clearAll(db);
  await insertCategories(db);
  await db.users.insertOne({ _id: 1, username, displayName: "Administrateur", role: "admin", secretHash, hue: 258, active: true, createdAt: now });
  await setCounter(db, "users", 1);
  await db.settings.insertOne(
    settingsDoc({
      name: "Mon magasin",
      address: "Adresse à compléter",
      city: "Ville",
      phone: "",
      email: "",
      taxId: "000000/A/A/M/000",
      tradeRegister: "",
      timbre: 1000,
      ticketFooter: "Merci de votre visite — شكرا على زيارتكم",
      invoiceYear: new Date(now).getFullYear(),
      invoiceSeq: 0,
      seededAt: now,
    }),
  );
  await logActivity(db, "Système", "Initialisation", "Magasin vide créé", now);
}

/** Wipes everything and rebuilds the full demo dataset (store, catalog, customers, users, 90 days of history). */
export async function seedDemo(db: DB): Promise<void> {
  const now = Date.now();
  const hashes = await Promise.all(SEED_USERS.map((u) => hashSecret(u.secret)));
  await clearAll(db);
  await insertCategories(db);

  const createdAt = now - HISTORY_DAYS * DAY;
  const userDocs: UserDoc[] = SEED_USERS.map((u, i) => ({
    _id: i + 1,
    username: u.username,
    displayName: u.displayName,
    role: u.role,
    secretHash: hashes[i] ?? "",
    hue: u.hue,
    active: true,
    createdAt,
  }));
  await db.users.insertMany(userDocs);
  const users: User[] = userDocs.map(({ secretHash: _s, _id, ...u }) => ({ id: _id, ...u }));

  const products: (Product & { popularity: number })[] = SEED_PRODUCTS.map((p, i) => {
    const salePrice = dinars(p.price);
    const ht = salePrice / (1 + p.vat / 100);
    const marginFactor = p.categoryId === "beaute" || p.categoryId === "bricolage" ? 0.66 : 0.75;
    return {
      id: i + 1,
      barcode: completeEan13(p.body),
      name: p.name,
      nameAr: p.nameAr,
      brand: p.brand,
      format: p.format,
      categoryId: p.categoryId,
      purchasePrice: Math.round((ht * marginFactor) / 10) * 10,
      salePrice,
      vatRate: p.vat,
      stock: p.stock,
      minStock: p.min,
      active: true,
      createdAt,
      updatedAt: now,
      popularity: p.popularity,
    };
  });
  await db.products.insertMany(products.map(({ id, popularity: _p, ...p }): ProductDoc => ({ _id: id, ...p, image: null } as unknown as ProductDoc)));

  const history = generateHistory({ products, users, days: HISTORY_DAYS, now, timbre: SEED_STORE.timbre, prefix: "FAC" });
  const { customers, payments } = applyCreditHistory(history.sales, now);
  await db.customers.insertMany(customers);
  if (payments.length) await db.payments.insertMany(payments);
  await db.sales.insertMany(history.sales.map((s, i) => ({ _id: i + 1, ...s })));
  await db.movements.insertMany(history.movements.map((m, i) => ({ _id: i + 1, ...m })));
  await db.activity.insertMany(history.activity.map((a, i) => ({ _id: i + 1, ...a })));

  await db.settings.insertOne(settingsDoc({ ...SEED_STORE, invoiceYear: history.year, invoiceSeq: history.seq, seededAt: now }));
  await setCounter(db, "users", users.length);
  await setCounter(db, "products", products.length);
  await setCounter(db, "sales", history.sales.length);
  await setCounter(db, "movements", history.movements.length);
  await setCounter(db, "activity", history.activity.length);
  await setCounter(db, "customers", customers.length);
  await setCounter(db, "customerPayments", payments.length);
  await logActivity(db, "Système", "Initialisation", "Données de démonstration générées", now);
}

/**
 * Demo credit accounts: turns ~7 % of the generated sales into credit sales and generates
 * repayments. Regular customers settle their account every two weeks; the first customer barely
 * pays, so the demo shows a "high unpaid credit" notification.
 */
function applyCreditHistory(sales: Omit<Sale, "id">[], now: number) {
  const rnd = createRandom(4242);
  const customers: CustomerDoc[] = SEED_CUSTOMERS.map((c, i) => ({
    _id: i + 1,
    name: c.name,
    phone: c.phone,
    note: c.note,
    creditLimit: c.creditLimit,
    active: true,
    createdAt: now - HISTORY_DAYS * DAY,
  }));
  const weights = new Map(SEED_CUSTOMERS.map((c, i) => [i + 1, c.weight]));
  const [late, ...regular] = customers;
  const balances = new Map<number, number>(customers.map((c) => [c._id, 0]));

  for (const s of sales) {
    if (s.status !== "paid" || rnd.next() >= 0.07) continue;
    const c = rnd.pickWeighted(customers, (x) => weights.get(x._id) ?? 1);
    const debt = balances.get(c._id) ?? 0;
    if (c.creditLimit > 0 && debt + s.totalTTC > c.creditLimit) continue;
    s.paymentMethod = "credit";
    s.cashReceived = 0;
    s.change = 0;
    s.creditAmount = s.totalTTC;
    s.customerId = c._id;
    s.customerName = c.name;
    balances.set(c._id, debt + s.totalTTC);
  }

  const payments: { _id: number; customerId: number; date: number; amount: number; method: "cash" | "card"; note: string; userName: string }[] = [];
  const add = (p: Omit<(typeof payments)[number], "_id">) => payments.push({ _id: payments.length + 1, ...p });
  const own = (id: number) => sales.filter((s) => s.customerId === id && s.status === "paid");
  // Regular customers pay what they owed two weeks earlier, every 14 days.
  for (const c of regular) {
    const mine = own(c._id);
    for (let day = HISTORY_DAYS - 14; day >= 7; day -= 14) {
      const payAt = now - day * DAY + 10 * 3_600_000;
      const due = mine.filter((s) => s.date < payAt - 3 * DAY && s.date >= payAt - 17 * DAY).reduce((sum, s) => sum + s.creditAmount, 0);
      if (due > 0) add({ customerId: c._id, date: payAt, amount: due, method: rnd.next() < 0.8 ? "cash" : "card", note: "Règlement quinzaine", userName: "Admin" });
    }
  }
  // The late customer paid once, a small amount.
  if (late) {
    const owed = own(late._id).filter((s) => s.date < now - 60 * DAY).reduce((sum, s) => sum + s.creditAmount, 0);
    const amount = Math.min(owed, 30_000);
    if (amount > 0) add({ customerId: late._id, date: now - 55 * DAY, amount, method: "cash", note: "Acompte", userName: "Admin" });
  }
  return { customers, payments };
}

/** Removes products, sales, customers, stock movements and activity. Keeps store settings, categories and users. */
export async function clearBusinessData(db: DB, userName: string): Promise<void> {
  for (const col of [db.sales, db.payments, db.customers, db.movements, db.activity, db.products]) {
    await (col as unknown as { deleteMany: (f: object) => Promise<unknown> }).deleteMany({});
  }
  await db.settings.updateOne({ _id: "store" }, { $set: { invoiceSeq: 0, invoiceYear: new Date().getFullYear() } });
  await logActivity(db, userName, "Base vidée", "Produits, ventes, clients et mouvements supprimés");
}
