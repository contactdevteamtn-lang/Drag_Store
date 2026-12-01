import os from "node:os";
import { Router } from "express";
import { z } from "zod";
import { getSettings, logActivity, toActivity, toCategory, type DB } from "../db/database.ts";
import { forbidden } from "../lib/errors.ts";
import { currentUser, requireAdmin } from "../middleware/auth.ts";
import { parse } from "../middleware/security.ts";
import { clearBusinessData, seedDemo } from "../db/seed.ts";
import { computeAlerts } from "../services/alerts.ts";
import type { BackupService } from "../services/backup.ts";

const settingsSchema = z.object({
  name: z.string().trim().min(2).max(100),
  address: z.string().trim().min(2).max(200),
  city: z.string().trim().min(2).max(100),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(""), z.email().max(120)]),
  taxId: z.string().trim().min(3).max(40),
  tradeRegister: z.string().trim().max(40),
  timbre: z.number().int().min(0).max(100_000),
  applyTimbre: z.boolean(),
  invoicePrefix: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z0-9]{2,6}$/),
  ticketFooter: z.string().trim().max(200),
  sellerMaxDiscountPct: z.number().int().min(0).max(100),
  creditAlertAmount: z.number().int().min(0).max(100_000_000),
  creditAlertDays: z.number().int().min(0).max(3650),
});

export function storeRouter(deps: { db: DB; allowDemoReset: boolean; backups: BackupService }) {
  const { db } = deps;
  const router = Router();

  router.get("/settings", async (_req, res) => {
    res.json(await getSettings(db));
  });

  router.put("/settings", requireAdmin, async (req, res) => {
    const s = parse(settingsSchema, req.body);
    // Explicit field list: nothing else from the request body can reach the document.
    await db.settings.updateOne(
      { _id: "store" },
      {
        $set: {
          name: s.name,
          address: s.address,
          city: s.city,
          phone: s.phone,
          email: s.email,
          taxId: s.taxId,
          tradeRegister: s.tradeRegister,
          timbre: s.timbre,
          applyTimbre: s.applyTimbre,
          invoicePrefix: s.invoicePrefix,
          ticketFooter: s.ticketFooter,
          sellerMaxDiscountPct: s.sellerMaxDiscountPct,
          creditAlertAmount: s.creditAlertAmount,
          creditAlertDays: s.creditAlertDays,
        },
      },
    );
    await logActivity(db, currentUser(req).displayName, "Paramètres", "Informations magasin modifiées");
    res.json(await getSettings(db));
  });

  // Login-screen photo: re-encoded to WebP by the browser (max 1600 px), ~550 KB max here.
  const loginImageSchema = z.object({
    image: z
      .string()
      .max(560_000)
      .regex(/^data:image\/(webp|jpeg|png);base64,[A-Za-z0-9+/]+=*$/, "invalidImage")
      .nullable(),
  });
  router.put("/settings/login-image", requireAdmin, async (req, res) => {
    const { image } = parse(loginImageSchema, req.body);
    await db.settings.updateOne({ _id: "store" }, { $set: { loginImage: image } });
    await logActivity(db, currentUser(req).displayName, "Paramètres", image ? "Image de connexion modifiée" : "Image de connexion par défaut");
    res.status(204).end();
  });

  router.get("/categories", async (_req, res) => {
    res.json((await db.categories.find().sort({ order: 1 }).toArray()).map(toCategory));
  });

  // LAN addresses of this server, so a till can show phones which URL to open (/scanner).
  router.get("/server-info", (_req, res) => {
    const addresses = Object.values(os.networkInterfaces())
      .flat()
      .filter((a) => a && a.family === "IPv4" && !a.internal)
      .map((a) => a!.address);
    res.json({ addresses });
  });

  router.get("/alerts", async (_req, res) => {
    res.json(await computeAlerts(db));
  });

  router.get("/activity", requireAdmin, async (req, res) => {
    const limit = Math.min(500, Math.max(1, Number(req.query.limit) || 60));
    res.json((await db.activity.find().sort({ date: -1, _id: -1 }).limit(limit).toArray()).map(toActivity));
  });

  router.get("/admin/stats", requireAdmin, async (_req, res) => {
    const [products, sales, movements, customers] = await Promise.all([
      db.products.estimatedDocumentCount(),
      db.sales.estimatedDocumentCount(),
      db.movements.estimatedDocumentCount(),
      db.customers.estimatedDocumentCount(),
    ]);
    res.json({
      products,
      sales,
      movements,
      customers,
      demoResetAllowed: deps.allowDemoReset,
      lastBackup: deps.backups.list()[0] ?? null,
    });
  });

  router.get("/admin/backups", requireAdmin, (_req, res) => {
    res.json(deps.backups.list());
  });

  router.post("/admin/backups", requireAdmin, async (req, res) => {
    const b = await deps.backups.run();
    await logActivity(db, currentUser(req).displayName, "Sauvegarde", b.file);
    res.status(201).json(b);
  });

  router.post("/admin/wipe", requireAdmin, async (req, res) => {
    await clearBusinessData(db, currentUser(req).displayName);
    res.status(204).end();
  });

  router.post("/admin/reset-demo", requireAdmin, async (_req, res) => {
    if (!deps.allowDemoReset) throw forbidden("Réinitialisation démo désactivée sur ce serveur");
    await seedDemo(db); // also deletes every session, including the caller's
    res.status(204).end();
  });

  return router;
}
