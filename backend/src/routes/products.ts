import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db/database.ts";
import { notFound } from "../lib/errors.ts";
import { isValidEan13 } from "../lib/invoice.ts";
import { currentUser, requireAdmin } from "../middleware/auth.ts";
import { idParam, parse } from "../middleware/security.ts";
import {
  adjustStock,
  createProduct,
  deleteProduct,
  getProduct,
  getProductByBarcode,
  listMovements,
  listProducts,
  redactProduct,
  updateProduct,
} from "../services/products.ts";

const MAX_IMAGE_CHARS = 400_000; // ~300 KB decoded; the client resizes to 320 px WebP first
const millimes = z.number().int().min(0).max(100_000_000);
const text = (max: number) => z.string().trim().max(max);

const productSchema = z.object({
  barcode: z
    .string()
    .trim()
    .regex(/^[0-9A-Za-z]{4,32}$/, "barcodeFormat")
    .refine((v) => !/^\d{13}$/.test(v) || isValidEan13(v), "invalidEan"),
  name: text(120).min(2),
  nameAr: text(120).default(""),
  brand: text(80).default(""),
  format: text(40).min(1),
  categoryId: text(40).min(1),
  purchasePrice: millimes,
  salePrice: millimes,
  vatRate: z.union([z.literal(0), z.literal(7), z.literal(13), z.literal(19)]),
  stock: z.number().int().min(0).max(1_000_000),
  minStock: z.number().int().min(0).max(1_000_000),
  image: z
    .string()
    .max(MAX_IMAGE_CHARS)
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/, "invalidImage")
    .optional()
    .nullable()
    .transform((v) => v ?? undefined),
  active: z.boolean().default(true),
});

const stockSchema = z.object({
  type: z.enum(["restock", "adjustment"]),
  qty: z.number().int().min(0).max(1_000_000),
  note: text(80).default(""),
});

export function productsRouter(db: DB) {
  const router = Router();

  router.get("/", async (req, res) => {
    const user = currentUser(req);
    const activeOnly = req.query.active === "1";
    res.json((await listProducts(db, { activeOnly })).map((p) => redactProduct(p, user.role)));
  });

  router.get("/barcode/:code", async (req, res) => {
    const code = String(req.params.code);
    if (!/^[0-9A-Za-z]{4,32}$/.test(code)) throw notFound("Produit introuvable");
    const p = await getProductByBarcode(db, code);
    if (!p || !p.active) throw notFound("Produit introuvable");
    res.json(redactProduct(p, currentUser(req).role));
  });

  router.get("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    const p = await getProduct(db, id);
    if (!p) throw notFound("Produit introuvable");
    res.json(redactProduct(p, currentUser(req).role));
  });

  router.get("/:id/movements", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    res.json(await listMovements(db, id));
  });

  router.post("/", requireAdmin, async (req, res) => {
    const data = parse(productSchema, req.body);
    res.status(201).json(await createProduct(db, data, currentUser(req)));
  });

  router.put("/:id", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    res.json(await updateProduct(db, id, parse(productSchema, req.body), currentUser(req)));
  });

  router.delete("/:id", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    await deleteProduct(db, id, currentUser(req));
    res.status(204).end();
  });

  router.post("/:id/stock", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    const body = parse(stockSchema, req.body);
    res.json(await adjustStock(db, { productId: id, ...body }, currentUser(req)));
  });

  return router;
}
