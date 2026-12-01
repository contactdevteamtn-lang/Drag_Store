import { MongoClient, type ClientSession, type Collection, type Db } from "mongodb";
import type {
  ActivityLog,
  Category,
  Customer,
  CustomerPayment,
  Product,
  Role,
  Sale,
  StockMovement,
  StoreSettings,
  User,
} from "../lib/types.ts";

/**
 * MongoDB data layer.
 *
 * - Entities keep small integer ids (`_id: number`) so the API and the UI stay unchanged; ids come
 *   from the `counters` collection (atomic $inc).
 * - Multi-document writes (checkout, cancellation, repayments…) run in a transaction when the
 *   server supports it (MongoDB Atlas and any replica set). On a standalone server they run without
 *   one, and the code still relies on guarded single-document updates (e.g. stock never < 0).
 * - Money stays in integer millimes.
 */

type WithNumId<T> = Omit<T, "id"> & { _id: number };

export type SettingsDoc = Omit<StoreSettings, "id"> & {
  _id: "store";
  /** Login-screen photo (WebP data URL). Kept out of StoreSettings: served by /auth/branding. */
  loginImage?: string | null;
};
export type CategoryDoc = Omit<Category, "id"> & { _id: string; order: number };
export type ProductDoc = WithNumId<Product>;
export type UserDoc = WithNumId<User> & { secretHash: string };
export type SessionDoc = { _id: string; userId: number; createdAt: Date; expiresAt: Date; ip: string | null; userAgent: string };
export type SaleDoc = WithNumId<Sale>;
export type MovementDoc = WithNumId<StockMovement>;
export type ActivityDoc = WithNumId<ActivityLog>;
export type CustomerDoc = WithNumId<Omit<Customer, "balance" | "unpaidSince" | "lastPaymentAt">>;
export type PaymentDoc = WithNumId<CustomerPayment>;
type CounterDoc = { _id: string; seq: number };

export type CounterName = "products" | "users" | "sales" | "movements" | "activity" | "customers" | "customerPayments";

export class Store {
  readonly client: MongoClient;
  readonly db: Db;
  /** False on a standalone mongod (no replica set): writes then run without transactions. */
  transactions = true;

  readonly settings: Collection<SettingsDoc>;
  readonly categories: Collection<CategoryDoc>;
  readonly products: Collection<ProductDoc>;
  readonly users: Collection<UserDoc>;
  readonly sessions: Collection<SessionDoc>;
  readonly sales: Collection<SaleDoc>;
  readonly movements: Collection<MovementDoc>;
  readonly activity: Collection<ActivityDoc>;
  readonly customers: Collection<CustomerDoc>;
  readonly payments: Collection<PaymentDoc>;
  readonly counters: Collection<CounterDoc>;

  constructor(client: MongoClient, dbName: string) {
    this.client = client;
    this.db = client.db(dbName);
    this.settings = this.db.collection("settings");
    this.categories = this.db.collection("categories");
    this.products = this.db.collection("products");
    this.users = this.db.collection("users");
    this.sessions = this.db.collection("sessions");
    this.sales = this.db.collection("sales");
    this.movements = this.db.collection("movements");
    this.activity = this.db.collection("activity");
    this.customers = this.db.collection("customers");
    this.payments = this.db.collection("customerPayments");
    this.counters = this.db.collection("counters");
  }

  /** Every collection the app uses (backups, wipes). */
  get all() {
    return {
      settings: this.settings,
      categories: this.categories,
      products: this.products,
      users: this.users,
      sales: this.sales,
      movements: this.movements,
      activity: this.activity,
      customers: this.customers,
      customerPayments: this.payments,
      counters: this.counters,
    };
  }

  async close() {
    await this.client.close();
  }
}

export type DB = Store;

/** Optional transaction session to pass to every driver call inside `tx`. */
export type Tx = { session?: ClientSession };

export async function openDatabase(uri: string, dbName: string): Promise<Store> {
  const client = new MongoClient(uri, {
    appName: "dragstore",
    serverSelectionTimeoutMS: 10_000,
    // Never let a slow network hang a till forever.
    socketTimeoutMS: 30_000,
    retryWrites: true,
    // Optional fields set to undefined are not stored at all.
    ignoreUndefined: true,
  });
  await client.connect();
  const store = new Store(client, dbName);
  const hello = await store.db.admin().command({ hello: 1 });
  store.transactions = Boolean(hello.setName) || hello.msg === "isdbgrid";
  await ensureSchema(store);
  return store;
}

/** Creates collections and indexes (idempotent). Collections must exist before transactions use them. */
export async function ensureSchema(s: Store) {
  const existing = new Set((await s.db.listCollections({}, { nameOnly: true }).toArray()).map((c) => c.name));
  const names = [...Object.values(s.all).map((c) => c.collectionName), s.sessions.collectionName];
  for (const name of names) {
    // Ignore "already exists" races when two servers start together.
    if (!existing.has(name)) await s.db.createCollection(name).catch(() => undefined);
  }
  await Promise.all([
    s.products.createIndex({ barcode: 1 }, { unique: true }),
    s.products.createIndex({ categoryId: 1 }),
    s.users.createIndex({ username: 1 }, { unique: true }),
    // Expired sessions are deleted by MongoDB itself.
    s.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    s.sessions.createIndex({ userId: 1 }),
    s.sales.createIndex({ number: 1 }, { unique: true }),
    s.sales.createIndex({ date: -1 }),
    s.sales.createIndex({ customerId: 1, date: 1 }),
    s.movements.createIndex({ productId: 1, date: -1 }),
    s.activity.createIndex({ date: -1 }),
    s.payments.createIndex({ customerId: 1, date: 1 }),
  ]);
}

/**
 * Runs `fn` in a transaction (retried by the driver on transient errors) and returns its result.
 * Any thrown error aborts the transaction and is re-thrown.
 */
export async function tx<T>(s: Store, fn: (t: Tx) => Promise<T>): Promise<T> {
  if (!s.transactions) return fn({});
  const session = s.client.startSession();
  try {
    let result: T | undefined;
    await session.withTransaction(
      async () => {
        result = await fn({ session });
      },
      { readConcern: { level: "snapshot" }, writeConcern: { w: "majority" } },
    );
    return result as T;
  } finally {
    await session.endSession();
  }
}

export async function nextId(s: Store, name: CounterName, t: Tx = {}): Promise<number> {
  const doc = await s.counters.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { upsert: true, returnDocument: "after", ...t },
  );
  return doc!.seq;
}

/** Reserves `count` consecutive ids and returns the first one (bulk inserts). */
export async function reserveIds(s: Store, name: CounterName, count: number, t: Tx = {}): Promise<number> {
  const doc = await s.counters.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: count } },
    { upsert: true, returnDocument: "after", ...t },
  );
  return doc!.seq - count + 1;
}

export async function logActivity(s: Store, userName: string, action: string, details = "", date = Date.now(), t: Tx = {}) {
  await s.activity.insertOne({ _id: await nextId(s, "activity", t), date, userName, action, details }, t);
}

export async function insertMovement(s: Store, m: Omit<StockMovement, "id">, t: Tx = {}) {
  await s.movements.insertOne({ _id: await nextId(s, "movements", t), ...m }, t);
}

export async function getSettings(s: Store, t: Tx = {}): Promise<StoreSettings> {
  const doc = await s.settings.findOne({ _id: "store" }, t);
  if (!doc) throw new Error("Store settings missing");
  return toSettings(doc);
}

// ---------- document -> API object mappers ----------

const withId = <T extends { _id: unknown }>(d: T) => {
  const { _id, ...rest } = d;
  return { id: _id, ...rest };
};

export const toSettings = (d: SettingsDoc): StoreSettings => {
  const { loginImage: _image, ...rest } = withId(d);
  return rest as StoreSettings;
};
export const toCategory = (d: CategoryDoc): Category => {
  const { order: _order, ...rest } = withId(d);
  return rest as Category;
};
export const toProduct = (d: ProductDoc): Product => {
  const p = withId(d) as Product & { image?: string | null };
  if (p.image == null) delete p.image;
  return p;
};
export const toUser = (d: UserDoc): User => {
  const { secretHash: _hidden, ...rest } = withId(d);
  return rest as User;
};
export const toSale = (d: SaleDoc): Sale => withId(d) as Sale;
export const toMovement = (d: MovementDoc): StockMovement => withId(d) as StockMovement;
export const toActivity = (d: ActivityDoc): ActivityLog => withId(d) as ActivityLog;
export const toPayment = (d: PaymentDoc): CustomerPayment => withId(d) as CustomerPayment;
export const toCustomerBase = (d: CustomerDoc) => withId(d) as Omit<Customer, "balance" | "unpaidSince" | "lastPaymentAt">;

export type { Role };
