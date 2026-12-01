import { MongoServerError } from "mongodb";
import { insertMovement, logActivity, nextId, toMovement, toProduct, tx, type DB, type ProductDoc, type Tx } from "../db/database.ts";
import { badRequest, conflict, notFound } from "../lib/errors.ts";
import type { Product, Role, SessionUser, StockMovement, VatRate } from "../lib/types.ts";

export interface ProductInput {
  barcode: string;
  name: string;
  nameAr: string;
  brand: string;
  format: string;
  categoryId: string;
  purchasePrice: number;
  salePrice: number;
  vatRate: VatRate;
  stock: number;
  minStock: number;
  image?: string | undefined;
  active: boolean;
}

/** Sellers never see purchase prices (margins are confidential). */
export function redactProduct(p: Product, role: Role): Product {
  if (role === "admin") return p;
  return { ...p, purchasePrice: 0 };
}

const duplicateBarcode = () => conflict("DUPLICATE_BARCODE", "Code-barres déjà utilisé");
const isDuplicate = (e: unknown) => e instanceof MongoServerError && e.code === 11000;

export async function listProducts(db: DB, opts: { activeOnly?: boolean } = {}): Promise<Product[]> {
  const docs = await db.products
    .find(opts.activeOnly ? { active: true } : {})
    .collation({ locale: "fr" })
    .sort({ name: 1 })
    .toArray();
  return docs.map(toProduct);
}

export async function getProduct(db: DB, id: number, t: Tx = {}): Promise<Product | undefined> {
  const d = await db.products.findOne({ _id: id }, t);
  return d ? toProduct(d) : undefined;
}

export async function getProductByBarcode(db: DB, barcode: string, t: Tx = {}): Promise<Product | undefined> {
  const d = await db.products.findOne({ barcode }, t);
  return d ? toProduct(d) : undefined;
}

async function assertCategory(db: DB, categoryId: string, t: Tx) {
  if (!(await db.categories.findOne({ _id: categoryId }, t))) throw badRequest("UNKNOWN_CATEGORY", "Catégorie inconnue");
}

const fields = (data: ProductInput) => ({
  barcode: data.barcode,
  name: data.name,
  nameAr: data.nameAr,
  brand: data.brand,
  format: data.format,
  categoryId: data.categoryId,
  purchasePrice: data.purchasePrice,
  salePrice: data.salePrice,
  vatRate: data.vatRate,
  stock: data.stock,
  minStock: data.minStock,
  image: data.image ?? null,
  active: data.active,
});

export async function createProduct(db: DB, data: ProductInput, actor: SessionUser): Promise<Product> {
  try {
    return await tx(db, async (t) => {
      await assertCategory(db, data.categoryId, t);
      if (await getProductByBarcode(db, data.barcode, t)) throw duplicateBarcode();
      const now = Date.now();
      const doc = { _id: await nextId(db, "products", t), ...fields(data), createdAt: now, updatedAt: now } as ProductDoc;
      await db.products.insertOne(doc, t);
      await insertMovement(db, { productId: doc._id, date: now, type: "initial", qty: data.stock, reference: "Création produit", userName: actor.displayName }, t);
      await logActivity(db, actor.displayName, "Produit créé", data.name, now, t);
      return toProduct(doc);
    });
  } catch (e) {
    if (isDuplicate(e)) throw duplicateBarcode();
    throw e;
  }
}

export async function updateProduct(db: DB, id: number, data: ProductInput, actor: SessionUser): Promise<Product> {
  try {
    return await tx(db, async (t) => {
      const before = await getProduct(db, id, t);
      if (!before) throw notFound("Produit introuvable");
      await assertCategory(db, data.categoryId, t);
      const clash = await getProductByBarcode(db, data.barcode, t);
      if (clash && clash.id !== id) throw duplicateBarcode();
      const now = Date.now();
      const updated = await db.products.findOneAndUpdate(
        { _id: id },
        { $set: { ...fields(data), updatedAt: now } as Partial<ProductDoc> },
        { returnDocument: "after", ...t },
      );
      if (before.stock !== data.stock) {
        await insertMovement(db, { productId: id, date: now, type: "adjustment", qty: data.stock - before.stock, reference: "Modification fiche", userName: actor.displayName }, t);
      }
      await logActivity(db, actor.displayName, "Produit modifié", data.name, now, t);
      return toProduct(updated!);
    });
  } catch (e) {
    if (isDuplicate(e)) throw duplicateBarcode();
    throw e;
  }
}

export async function deleteProduct(db: DB, id: number, actor: SessionUser) {
  await tx(db, async (t) => {
    const p = await getProduct(db, id, t);
    if (!p) throw notFound("Produit introuvable");
    await db.products.deleteOne({ _id: id }, t);
    await logActivity(db, actor.displayName, "Produit supprimé", p.name, Date.now(), t);
  });
}

/** Restock adds `qty`; adjustment (inventory count) sets the stock to `qty`. */
export async function adjustStock(
  db: DB,
  params: { productId: number; type: "restock" | "adjustment"; qty: number; note: string },
  actor: SessionUser,
): Promise<Product> {
  return tx(db, async (t) => {
    const p = await getProduct(db, params.productId, t);
    if (!p) throw notFound("Produit introuvable");
    const now = Date.now();
    const next = Math.max(0, params.type === "restock" ? p.stock + params.qty : params.qty);
    const updated = await db.products.findOneAndUpdate(
      { _id: p.id },
      { $set: { stock: next, updatedAt: now } },
      { returnDocument: "after", ...t },
    );
    await insertMovement(
      db,
      {
        productId: p.id,
        date: now,
        type: params.type,
        qty: next - p.stock,
        reference: params.note || (params.type === "restock" ? "Réception" : "Inventaire"),
        userName: actor.displayName,
      },
      t,
    );
    await logActivity(db, actor.displayName, params.type === "restock" ? "Réception stock" : "Ajustement stock", `${p.name} : ${p.stock} → ${next}`, now, t);
    return toProduct(updated!);
  });
}

export async function listMovements(db: DB, productId: number, limit = 50): Promise<StockMovement[]> {
  return (await db.movements.find({ productId }).sort({ date: -1, _id: -1 }).limit(limit).toArray()).map(toMovement);
}
