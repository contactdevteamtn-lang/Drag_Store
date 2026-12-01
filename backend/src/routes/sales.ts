import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db/database.ts";
import { badRequest, notFound } from "../lib/errors.ts";
import { currentUser, requireAdmin } from "../middleware/auth.ts";
import { idParam, parse } from "../middleware/security.ts";
import { cancelSale, createSale, getSale, listSales, redactSale } from "../services/sales.ts";

const pct = z.number().min(0).max(100);
const MAX_RANGE_MS = 400 * 86_400_000;

const checkoutSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        qty: z.number().int().min(1).max(10_000),
        discountPct: pct.default(0),
      }),
    )
    .min(1, "emptyCart")
    .max(200),
  globalDiscountPct: pct.default(0),
  paymentMethod: z.enum(["cash", "card", "credit"]),
  customerId: z.number().int().positive().optional(),
  cashReceived: z.number().int().min(0).max(100_000_000).default(0),
});

const rangeSchema = z.object({
  from: z.coerce.number().int().min(0),
  to: z.coerce.number().int().min(0),
});

const cancelSchema = z.object({ reason: z.string().trim().max(200).default("") });

export function salesRouter(db: DB) {
  const router = Router();

  router.get("/", async (req, res) => {
    const { from, to } = parse(rangeSchema, req.query);
    if (from > to) throw badRequest("INVALID_RANGE", "Période invalide");
    if (to - from > MAX_RANGE_MS) throw badRequest("RANGE_TOO_LARGE", "Période trop longue (400 jours max)");
    const role = currentUser(req).role;
    res.json((await listSales(db, from, to)).map((s) => redactSale(s, role)));
  });

  router.get("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    const sale = await getSale(db, id);
    if (!sale) throw notFound("Facture introuvable");
    res.json(redactSale(sale, currentUser(req).role));
  });

  router.post("/", async (req, res) => {
    const user = currentUser(req);
    const sale = await createSale(db, parse(checkoutSchema, req.body), user);
    res.status(201).json(redactSale(sale, user.role));
  });

  router.post("/:id/cancel", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    const { reason } = parse(cancelSchema, req.body ?? {});
    res.json(await cancelSale(db, id, reason || "—", currentUser(req)));
  });

  return router;
}
