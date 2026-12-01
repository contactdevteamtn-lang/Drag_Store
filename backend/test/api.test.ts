import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import type { Server } from "node:http";
import { after, before, describe, it } from "node:test";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { createApp } from "../src/app.ts";
import { loadConfig } from "../src/config.ts";
import { openDatabase, type DB } from "../src/db/database.ts";
import { seedDemo } from "../src/db/seed.ts";

let server: Server;
let base: string;
let db: DB;
let mongo: MongoMemoryReplSet;

// A throw-away single-node replica set, so checkout/cancellation run in real transactions.
before(async () => {
  mongo = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: "wiredTiger" } });
  const config = loadConfig({
    NODE_ENV: "test",
    MONGODB_URI: mongo.getUri(),
    MONGODB_DB: "dragstore_test",
    STATIC_DIR: "./does-not-exist",
    ALLOW_DEMO_RESET: "false",
  });
  db = await openDatabase(config.mongoUri, config.mongoDb);
  assert.ok(db.transactions, "tests expect transactions");
  await seedDemo(db);
  server = createApp(config, db).listen(0);
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
});

after(async () => {
  server.close();
  await db.close();
  await mongo.stop();
});

type Res = { status: number; body: any; cookie?: string | undefined };
async function call(method: string, path: string, opts: { body?: unknown; cookie?: string | undefined; headers?: Record<string, string> } = {}): Promise<Res> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.body !== undefined) headers["content-type"] ??= "application/json";
  if (opts.cookie) headers.cookie = opts.cookie;
  const res = await fetch(base + path, { method, headers, body: opts.body === undefined ? undefined : typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body) });
  const text = await res.text();
  const setCookie = res.headers.get("set-cookie");
  return { status: res.status, body: text ? JSON.parse(text) : null, cookie: setCookie?.split(";")[0] };
}

async function profileId(role: "admin" | "seller") {
  const { body } = await call("GET", "/auth/profiles");
  return (body as { id: number; role: string }[]).find((p) => p.role === role)!.id;
}

async function login(role: "admin" | "seller") {
  const secret = role === "admin" ? "admin123" : "1234";
  const res = await call("POST", "/auth/login", { body: { userId: await profileId(role), secret } });
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.cookie!;
}

/** Reuses a still-valid session so the suite stays under the per-IP login rate limit. */
const sessionCache = new Map<string, string>();
async function session(role: "admin" | "seller") {
  const cached = sessionCache.get(role);
  if (cached && (await call("GET", "/auth/me", { cookie: cached })).status === 200) return cached;
  const fresh = await login(role);
  sessionCache.set(role, fresh);
  return fresh;
}

describe("auth", () => {
  it("public profiles expose no secrets or usernames", async () => {
    const { status, body } = await call("GET", "/auth/profiles");
    assert.equal(status, 200);
    assert.ok(body.length >= 3);
    for (const p of body) assert.deepEqual(Object.keys(p).sort(), ["displayName", "hue", "id", "role"]);
  });

  it("rejects unauthenticated access", async () => {
    assert.equal((await call("GET", "/products")).status, 401);
    assert.equal((await call("GET", "/auth/me")).status, 204); // anonymous: no user, no error
  });

  it("logs in with an httpOnly, SameSite=Strict cookie", async () => {
    const res = await fetch(`${base}/auth/login`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: await profileId("admin"), secret: "admin123" }),
    });
    const cookie = res.headers.get("set-cookie") ?? "";
    assert.equal(res.status, 200);
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
  });

  it("logs in with username + password (classic form)", async () => {
    const ok = await call("POST", "/auth/login", { body: { username: "  ADMIN ", secret: "admin123" } });
    assert.equal(ok.status, 200, JSON.stringify(ok.body));
    assert.equal(ok.body.role, "admin");
    assert.ok(ok.cookie?.startsWith("ds_sid="));
    const pin = await call("POST", "/auth/login", { body: { username: "vendeur1", secret: "1234" } });
    assert.equal(pin.status, 200);
    assert.equal(pin.body.role, "seller");
  });

  it("gives the same answer for an unknown username and a wrong password", async () => {
    const unknown = await call("POST", "/auth/login", { body: { username: "nobody", secret: "whatever1" } });
    const wrong = await call("POST", "/auth/login", { body: { username: "admin", secret: "wrong-pass" } });
    assert.equal(unknown.status, 401);
    assert.deepEqual(unknown.body, wrong.body);
  });

  it("requires exactly one of userId / username", async () => {
    assert.equal((await call("POST", "/auth/login", { body: { secret: "x" } })).status, 400);
    assert.equal((await call("POST", "/auth/login", { body: { userId: 1, username: "admin", secret: "admin123" } })).status, 400);
  });

  it("locks an account after repeated wrong PINs", async () => {
    const sellers = (await call("GET", "/auth/profiles")).body.filter((p: { role: string }) => p.role === "seller");
    const target = sellers[1].id; // keep sellers[0] usable for other tests
    for (let i = 0; i < 5; i++) assert.equal((await call("POST", "/auth/login", { body: { userId: target, secret: "0000" } })).status, 401);
    const locked = await call("POST", "/auth/login", { body: { userId: target, secret: "5678" } });
    assert.equal(locked.status, 429);
    assert.equal(locked.body.error.code, "LOGIN_LOCKED");
  });

  it("logout invalidates the session server-side", async () => {
    const cookie = await login("admin");
    assert.equal((await call("GET", "/auth/me", { cookie })).status, 200);
    assert.equal((await call("POST", "/auth/logout", { cookie })).status, 204);
    assert.equal((await call("GET", "/auth/me", { cookie })).status, 204);
  });
});

describe("authorization", () => {
  it("sellers cannot use admin endpoints", async () => {
    const cookie = await login("seller");
    assert.equal((await call("GET", "/users", { cookie })).status, 403);
    assert.equal((await call("GET", "/activity", { cookie })).status, 403);
    assert.equal((await call("POST", "/admin/wipe", { cookie })).status, 403);
    assert.equal((await call("PUT", "/settings", { cookie, body: {} })).status, 403);
    assert.equal((await call("POST", "/products", { cookie, body: {} })).status, 403);
  });

  it("sellers never receive purchase prices or cost", async () => {
    const cookie = await login("seller");
    const products = (await call("GET", "/products", { cookie })).body;
    assert.ok(products.every((p: { purchasePrice: number }) => p.purchasePrice === 0));
    const now = Date.now();
    const sales = (await call("GET", `/sales?from=${now - 7 * 86_400_000}&to=${now}`, { cookie })).body;
    assert.ok(sales.length > 0);
    assert.ok(sales.every((s: { cost: number; lines: { purchasePrice: number }[] }) => s.cost === 0 && s.lines.every((l) => l.purchasePrice === 0)));
  });

  it("demo reset is refused when disabled by config", async () => {
    const cookie = await login("admin");
    assert.equal((await call("POST", "/admin/reset-demo", { cookie })).status, 403);
  });
});

describe("CSRF guard", () => {
  it("rejects a foreign Origin", async () => {
    const cookie = await login("admin");
    const res = await call("POST", "/admin/wipe", { cookie, headers: { origin: "https://evil.example" } });
    assert.equal(res.status, 403);
  });

  it("rejects form-encoded bodies", async () => {
    const res = await call("POST", "/auth/login", { body: "userId=1&secret=x", headers: { "content-type": "application/x-www-form-urlencoded" } });
    assert.equal(res.status, 415);
  });
});

describe("sales", () => {
  it("prices come from the database, not the client", async () => {
    const cookie = await session("seller");
    const products = (await call("GET", "/products?active=1", { cookie })).body as { id: number; stock: number; salePrice: number }[];
    const p = products.find((x) => x.stock > 5)!;
    const res = await call("POST", "/sales", {
      cookie,
      // unitPrice / total are not part of the contract and must be ignored
      body: { lines: [{ productId: p.id, qty: 2, discountPct: 0, unitPrice: 1 }], globalDiscountPct: 0, paymentMethod: "card", cashReceived: 0, totalTTC: 1 },
    });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    assert.equal(res.body.lines[0].unitPrice, p.salePrice);
    assert.equal(res.body.gross, p.salePrice * 2);
    const after = (await call("GET", `/products/${p.id}`, { cookie })).body;
    assert.equal(after.stock, p.stock - 2);
  });

  it("refuses to oversell", async () => {
    const cookie = await session("seller");
    const p = ((await call("GET", "/products?active=1", { cookie })).body as { id: number; stock: number }[])[0]!;
    const res = await call("POST", "/sales", { cookie, body: { lines: [{ productId: p.id, qty: p.stock + 1 }], paymentMethod: "card" } });
    assert.equal(res.status, 409);
    assert.equal(res.body.error.code, "INSUFFICIENT_STOCK");
  });

  it("refuses insufficient cash", async () => {
    const cookie = await session("seller");
    const p = ((await call("GET", "/products?active=1", { cookie })).body as { id: number; stock: number }[]).find((x) => x.stock > 0)!;
    const res = await call("POST", "/sales", { cookie, body: { lines: [{ productId: p.id, qty: 1 }], paymentMethod: "cash", cashReceived: 1 } });
    assert.equal(res.status, 400);
    assert.equal(res.body.error.code, "INSUFFICIENT_PAYMENT");
  });

  it("only admins cancel, and stock is restored", async () => {
    const seller = await session("seller");
    const admin = await session("admin");
    const p = ((await call("GET", "/products?active=1", { cookie: admin })).body as { id: number; stock: number }[]).find((x) => x.stock > 3)!;
    const sale = (await call("POST", "/sales", { cookie: seller, body: { lines: [{ productId: p.id, qty: 3 }], paymentMethod: "card" } })).body;
    assert.equal((await call("POST", `/sales/${sale.id}/cancel`, { cookie: seller, body: { reason: "x" } })).status, 403);
    const cancelled = await call("POST", `/sales/${sale.id}/cancel`, { cookie: admin, body: { reason: "Erreur" } });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.status, "cancelled");
    assert.equal((await call("GET", `/products/${p.id}`, { cookie: admin })).body.stock, p.stock);
    assert.equal((await call("POST", `/sales/${sale.id}/cancel`, { cookie: admin, body: {} })).status, 409);
  });
});

describe("products & users", () => {
  it("validates EAN-13 and rejects duplicates", async () => {
    const cookie = await session("admin");
    const base = { name: "Test", nameAr: "", brand: "", format: "1 u", categoryId: "entretien", purchasePrice: 100, salePrice: 200, vatRate: 19, stock: 1, minStock: 0 };
    assert.equal((await call("POST", "/products", { cookie, body: { ...base, barcode: "6191234567891" } })).status, 400);
    const existing = (await call("GET", "/products", { cookie })).body[0].barcode;
    const dup = await call("POST", "/products", { cookie, body: { ...base, barcode: existing } });
    assert.equal(dup.status, 409);
    assert.equal(dup.body.error.code, "DUPLICATE_BARCODE");
  });

  it("rejects non-image data in the image field", async () => {
    const cookie = await session("admin");
    const p = (await call("GET", "/products", { cookie })).body[0];
    const res = await call("PUT", `/products/${p.id}`, { cookie, body: { ...p, image: "data:text/html;base64,PHNjcmlwdD4=" } });
    assert.equal(res.status, 400);
  });

  it("an admin cannot delete themself, and the last admin is protected", async () => {
    const cookie = await session("admin");
    const me = (await call("GET", "/auth/me", { cookie })).body;
    assert.equal((await call("DELETE", `/users/${me.id}`, { cookie })).status, 400);
    const demote = await call("PUT", `/users/${me.id}`, { cookie, body: { username: me.username, displayName: me.displayName, role: "seller", secret: "1111", hue: 10 } });
    assert.equal(demote.status, 400);
  });

  it("changing a seller's PIN revokes their sessions", async () => {
    const admin = await session("admin");
    const seller = await session("seller");
    const me = (await call("GET", "/auth/me", { cookie: seller })).body;
    const res = await call("PUT", `/users/${me.id}`, { cookie: admin, body: { username: me.username, displayName: me.displayName, role: "seller", secret: "4321", hue: me.hue } });
    assert.equal(res.status, 200);
    assert.equal((await call("GET", "/auth/me", { cookie: seller })).status, 204);
    // restore for other tests
    await call("PUT", `/users/${me.id}`, { cookie: admin, body: { username: me.username, displayName: me.displayName, role: "seller", secret: "1234", hue: me.hue } });
  });

  it("does not store secrets in clear or with a fast hash", async () => {
    const rows = await db.users.find().toArray();
    assert.ok(rows.length > 0 && rows.every((r) => r.secretHash.startsWith("scrypt$")));
  });

  it("never returns secret hashes and rejects query operators in bodies", async () => {
    const cookie = await session("admin");
    const users = (await call("GET", "/users", { cookie })).body as Record<string, unknown>[];
    assert.ok(users.every((u) => !("secretHash" in u) && !("_id" in u)));
    // NoSQL injection attempt: an object instead of a string is refused by validation.
    const res = await call("POST", "/auth/login", { body: { username: { $ne: "x" }, secret: { $ne: "x" } } });
    assert.equal(res.status, 400);
  });
});

describe("seed catalogue", () => {
  it("has at least 35 products with valid 619 EAN-13 barcodes", async () => {
    const { SEED_PRODUCTS } = await import("../src/db/seed-catalog.ts");
    const { completeEan13, isValidEan13 } = await import("../src/lib/invoice.ts");
    assert.ok(SEED_PRODUCTS.length >= 35);
    for (const p of SEED_PRODUCTS) assert.ok(p.body.startsWith("619") && isValidEan13(completeEan13(p.body)));
  });
});

describe("customer credit", () => {
  async function firstProduct(cookie: string) {
    return ((await call("GET", "/products?active=1", { cookie })).body as { id: number; stock: number; salePrice: number }[]).find((x) => x.stock > 5)!;
  }

  it("sells on credit with a down payment and tracks the balance", async () => {
    const seller = await session("seller");
    const c = (await call("POST", "/customers", { cookie: seller, body: { name: "Client test", phone: "+216 11 222 333", creditLimit: 999_999 } })).body;
    assert.equal(c.creditLimit, 0, "a seller cannot grant a credit limit");
    const p = await firstProduct(seller);
    const sale = await call("POST", "/sales", {
      cookie: seller,
      body: { lines: [{ productId: p.id, qty: 2 }], paymentMethod: "credit", customerId: c.id, cashReceived: 500 },
    });
    assert.equal(sale.status, 201, JSON.stringify(sale.body));
    assert.equal(sale.body.customerName, "Client test");
    assert.equal(sale.body.creditAmount, sale.body.totalTTC - 500);
    const detail = (await call("GET", `/customers/${c.id}`, { cookie: seller })).body;
    assert.equal(detail.customer.balance, sale.body.creditAmount);
    assert.ok(detail.customer.unpaidSince > 0);

    // overpayment refused, partial then full repayment accepted
    assert.equal((await call("POST", `/customers/${c.id}/payments`, { cookie: seller, body: { amount: detail.customer.balance + 1 } })).status, 400);
    await call("POST", `/customers/${c.id}/payments`, { cookie: seller, body: { amount: 100 } });
    const paid = await call("POST", `/customers/${c.id}/payments`, { cookie: seller, body: { amount: detail.customer.balance - 100, method: "card" } });
    assert.equal(paid.status, 201);
    assert.equal(paid.body.customer.balance, 0);
    assert.equal(paid.body.customer.unpaidSince, null);
  });

  it("requires a customer, refuses full down payments and enforces the credit limit", async () => {
    const admin = await session("admin");
    const p = await firstProduct(admin);
    const noCustomer = await call("POST", "/sales", { cookie: admin, body: { lines: [{ productId: p.id, qty: 1 }], paymentMethod: "credit" } });
    assert.equal(noCustomer.body.error.code, "CUSTOMER_REQUIRED");
    const c = (await call("POST", "/customers", { cookie: admin, body: { name: "Plafond", creditLimit: 1 } })).body;
    const tooMuch = await call("POST", "/sales", { cookie: admin, body: { lines: [{ productId: p.id, qty: 1 }], paymentMethod: "credit", customerId: c.id } });
    assert.equal(tooMuch.status, 409);
    assert.equal(tooMuch.body.error.code, "CREDIT_LIMIT_EXCEEDED");
    const full = await call("POST", "/sales", {
      cookie: admin,
      body: { lines: [{ productId: p.id, qty: 1 }], paymentMethod: "credit", customerId: c.id, cashReceived: 100_000_000 },
    });
    assert.equal(full.body.error.code, "NOT_A_CREDIT");
  });

  it("cancelling a credit sale removes the debt; customers with history cannot be deleted", async () => {
    const admin = await session("admin");
    const c = (await call("POST", "/customers", { cookie: admin, body: { name: "Annulation" } })).body;
    const p = await firstProduct(admin);
    const sale = (await call("POST", "/sales", { cookie: admin, body: { lines: [{ productId: p.id, qty: 1 }], paymentMethod: "credit", customerId: c.id } })).body;
    await call("POST", `/sales/${sale.id}/cancel`, { cookie: admin, body: { reason: "test" } });
    assert.equal((await call("GET", `/customers/${c.id}`, { cookie: admin })).body.customer.balance, 0);
    const del = await call("DELETE", `/customers/${c.id}`, { cookie: admin });
    assert.equal(del.body.error.code, "CUSTOMER_HAS_HISTORY");
    const seller = await session("seller");
    assert.equal((await call("PUT", `/customers/${c.id}`, { cookie: seller, body: { name: "x y" } })).status, 403);
  });

  it("caps seller discounts with the store setting", async () => {
    const seller = await session("seller");
    const p = await firstProduct(seller);
    const res = await call("POST", "/sales", { cookie: seller, body: { lines: [{ productId: p.id, qty: 1, discountPct: 50 }], paymentMethod: "card" } });
    assert.equal(res.status, 403);
    const admin = await session("admin");
    const ok = await call("POST", "/sales", { cookie: admin, body: { lines: [{ productId: p.id, qty: 1, discountPct: 50 }], paymentMethod: "card" } });
    assert.equal(ok.status, 201);
  });
});

describe("alerts", () => {
  it("reports out-of-stock, low-stock and old unpaid credit", async () => {
    const cookie = await session("seller");
    const { status, body } = await call("GET", "/alerts", { cookie });
    assert.equal(status, 200);
    const kinds = new Set((body as { kind: string }[]).map((a) => a.kind));
    assert.ok(kinds.has("out_of_stock") && kinds.has("low_stock") && kinds.has("credit"), [...kinds].join(","));
    assert.equal(body[0].severity, "critical");
  });
});

describe("phone scanner relay", () => {
  it("relays codes from the phone to the paired till only", async () => {
    const till = await session("admin");
    const phone = await session("seller");
    const { code } = (await call("POST", "/scan-relay", { cookie: till })).body;
    assert.match(code, /^\d{6}$/);
    assert.equal((await call("GET", `/scan-relay/${code}`, { cookie: phone })).status, 200);
    assert.equal((await call("POST", `/scan-relay/${code}/scans`, { cookie: phone, body: { barcode: "6191234567890" } })).status, 204);
    const polled = await call("GET", `/scan-relay/${code}/scans?after=0&wait=0`, { cookie: till });
    assert.equal(polled.body.scans[0].code, "6191234567890");
    // another user cannot read the till's channel
    assert.equal((await call("GET", `/scan-relay/${code}/scans?after=0&wait=0`, { cookie: phone })).status, 404);
    await call("DELETE", `/scan-relay/${code}`, { cookie: till });
    assert.equal((await call("POST", `/scan-relay/${code}/scans`, { cookie: phone, body: { barcode: "12345678" } })).status, 404);
  });
});

describe("login picture", () => {
  it("is stored by an admin, served publicly, and validated", async () => {
    const admin = await session("admin");
    const seller = await session("seller");
    const png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
    assert.equal((await call("PUT", "/settings/login-image", { cookie: seller, body: { image: png } })).status, 403);
    assert.equal((await call("PUT", "/settings/login-image", { cookie: admin, body: { image: "data:image/svg+xml;base64,PHN2Zz4=" } })).status, 400);
    assert.equal((await call("PUT", "/settings/login-image", { cookie: admin, body: { image: png } })).status, 204);
    assert.equal((await call("GET", "/auth/branding")).body.loginImage, png);
    // never leaks into the regular settings payload
    assert.equal("loginImage" in (await call("GET", "/settings", { cookie: admin })).body, false);
    await call("PUT", "/settings/login-image", { cookie: admin, body: { image: null } });
    assert.equal((await call("GET", "/auth/branding")).body.loginImage, null);
  });
});
