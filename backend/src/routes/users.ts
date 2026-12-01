import { Router } from "express";
import { z } from "zod";
import type { DB } from "../db/database.ts";
import { currentUser } from "../middleware/auth.ts";
import { idParam, parse } from "../middleware/security.ts";
import type { SessionStore } from "../services/sessions.ts";
import { createUser, deleteUser, listUsers, updateUser } from "../services/users.ts";

const userSchema = z.object({
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9._-]{3,32}$/, "usernameFormat"),
  displayName: z.string().trim().min(2).max(60),
  role: z.enum(["admin", "seller"]),
  secret: z.string().max(128).optional(),
  hue: z.number().int().min(0).max(359).default(220),
  active: z.boolean().default(true),
});

/** Mounted behind requireAdmin. */
export function usersRouter(db: DB, sessions: SessionStore) {
  const router = Router();

  router.get("/", async (_req, res) => {
    res.json(await listUsers(db));
  });

  router.post("/", async (req, res) => {
    const data = parse(userSchema, req.body);
    res.status(201).json(await createUser(db, data, currentUser(req)));
  });

  router.put("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    const data = parse(userSchema, req.body);
    const { user, revokeSessions } = await updateUser(db, id, data, currentUser(req));
    if (revokeSessions) await sessions.destroyForUser(id, id === currentUser(req).id ? req.sessionToken : undefined);
    res.json(user);
  });

  router.delete("/:id", async (req, res) => {
    const { id } = parse(idParam, req.params);
    await deleteUser(db, id, currentUser(req));
    res.status(204).end();
  });

  return router;
}
