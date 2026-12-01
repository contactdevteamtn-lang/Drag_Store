import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db/database.ts";
import { currentUser, requireAdmin } from "../middleware/auth.ts";
import { idParam, parse } from "../middleware/security.ts";
import {
  addPayment,
  createCustomer,
  deleteCustomer,
  deletePayment,
  getCustomerDetail,
  listCustomers,
  updateCustomer,
} from "../services/customers.ts";

const customerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  phone: z
    .string()
    .trim()
    .max(30)
    .regex(/^[0-9+ ().-]*$/, "invalidPhone")
    .default(""),
  note: z.string().trim().max(200).default(""),
  creditLimit: z.number().int().min(0).max(100_000_000).default(0),
  active: z.boolean().default(true),
});

const paymentSchema = z.object({
  amount: z.number().int().min(1).max(100_000_000),
  method: z.enum(["cash", "card"]).default("cash"),
  note: z.string().trim().max(120).default(""),
});

const paymentParams = z.object({ id: z.coerce.number().int().positive(), paymentId: z.coerce.number().int().positive() });

/**
 * Customer accounts (sales on credit). Every signed-in user can list customers, create one at the
 * till and record a repayment; editing, deleting and cancelling a repayment are admin-only.
 */
export function customersRouter(db: DB) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json(await listCustomers(db));
  });

  router.get("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    res.json(await getCustomerDetail(db, id));
  });

  router.post("/", async (req, res) => {
    const data = parse(customerSchema, req.body);
    const user = currentUser(req);
    // Sellers can open an account at the till but cannot grant a credit limit above the default (none).
    res.status(201).json(await createCustomer(db, user.role === "admin" ? data : { ...data, creditLimit: 0, active: true }, user));
  });

  router.put("/:id", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    res.json(await updateCustomer(db, id, parse(customerSchema, req.body), currentUser(req)));
  });

  router.delete("/:id", requireAdmin, async (req, res) => {
    const { id } = parse(idParam, req.params);
    await deleteCustomer(db, id, currentUser(req));
    res.status(204).end();
  });

  router.post("/:id/payments", async (req, res) => {
    const { id } = parse(idParam, req.params);
    res.status(201).json(await addPayment(db, id, parse(paymentSchema, req.body), currentUser(req)));
  });

  router.delete("/:id/payments/:paymentId", requireAdmin, async (req, res) => {
    const { id, paymentId } = parse(paymentParams, req.params);
    res.json(await deletePayment(db, id, paymentId, currentUser(req)));
  });

  return router;
}
