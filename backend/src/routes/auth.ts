import { Router, type CookieOptions } from "express";
import { z } from "zod";
import { logActivity, type DB } from "../db/database.ts";
import { HttpError } from "../lib/errors.ts";
import { getDummyHash, verifySecret } from "../lib/password.ts";
import { SESSION_COOKIE, currentUser, requireAuth } from "../middleware/auth.ts";
import { LoginThrottle, rateLimit } from "../middleware/rate-limit.ts";
import { parse } from "../middleware/security.ts";
import type { SessionStore } from "../services/sessions.ts";
import { getUserAuth, getUserAuthByUsername, listProfiles } from "../services/users.ts";

/** Login either by picking a profile (userId) or with the classic form (username). */
const loginSchema = z
  .object({
    userId: z.number().int().positive().optional(),
    username: z.string().trim().toLowerCase().min(1).max(64).optional(),
    secret: z.string().min(1).max(128),
  })
  .refine((v) => (v.userId === undefined) !== (v.username === undefined), {
    message: "userId ou username requis (un seul)",
    path: ["username"],
  });

export function authRouter(deps: {
  db: DB;
  sessions: SessionStore;
  cookieSecure: boolean;
  sessionTtlMs: number;
  /** Interface hosted on another domain (CORS_ORIGINS): the cookie must be sent cross-site. */
  crossSite?: boolean;
}) {
  const { db, sessions } = deps;
  const router = Router();
  // Per account: 5 failures -> lock (a 4-digit PIN has only 10 000 values).
  // Per IP: a higher bar, so one cashier's typos do not lock every account on a shared till.
  const accountThrottle = new LoginThrottle(5);
  const ipThrottle = new LoginThrottle(20);

  const cookieOptions: CookieOptions = {
    httpOnly: true,
    // Cross-site cookies require SameSite=None, which browsers only accept with Secure.
    secure: deps.crossSite ? true : deps.cookieSecure,
    sameSite: deps.crossSite ? "none" : "strict",
    path: "/",
  };

  /** Store name and login picture, shown before sign-in (public, nothing sensitive). */
  router.get("/branding", async (_req, res) => {
    const s = await db.settings.findOne({ _id: "store" }, { projection: { name: 1, loginImage: 1 } });
    res.json({ name: s?.name ?? "", loginImage: s?.loginImage ?? null });
  });

  /** Profiles for the login screen (no secrets, no usernames). */
  router.get("/profiles", async (_req, res) => {
    res.json(await listProfiles(db));
  });

  router.post("/login", rateLimit({ windowMs: 60_000, max: 30 }), async (req, res) => {
    const { userId, username, secret } = parse(loginSchema, req.body);
    const user = userId !== undefined ? await getUserAuth(db, userId) : await getUserAuthByUsername(db, username!);
    // Same throttle bucket whether the account is reached by id or by username.
    const accountKey = [user ? `user:${user.id}` : userId !== undefined ? `user:${userId}` : `name:${username}`];
    const ipKey = [`ip:${req.ip ?? "unknown"}`];
    const locked = Math.max(accountThrottle.lockedFor(accountKey), ipThrottle.lockedFor(ipKey));
    if (locked > 0) {
      res.setHeader("Retry-After", String(Math.ceil(locked / 1000)));
      throw new HttpError(429, "LOGIN_LOCKED", `Trop de tentatives. Réessayez dans ${Math.ceil(locked / 60_000)} min.`);
    }

    // Always run scrypt, even for unknown users, so response time does not reveal which ids exist.
    const ok = await verifySecret(secret, user?.secretHash ?? (await getDummyHash()));
    if (!user || !user.active || !ok) {
      accountThrottle.fail(accountKey);
      ipThrottle.fail(ipKey);
      if (user) await logActivity(db, user.displayName, "Échec connexion", `IP ${req.ip ?? "?"}`);
      throw new HttpError(401, "INVALID_CREDENTIALS", "Identifiants incorrects");
    }
    accountThrottle.succeed(accountKey);

    // Rotate: never reuse a pre-existing session token on login.
    if (req.sessionToken) await sessions.destroy(req.sessionToken);
    const { token } = await sessions.create(user.id, { ip: req.ip, userAgent: req.get("user-agent") });
    res.cookie(SESSION_COOKIE, token, { ...cookieOptions, maxAge: deps.sessionTtlMs });
    await logActivity(db, user.displayName, "Connexion", user.role === "admin" ? "Mot de passe" : "Code PIN");
    res.json({ id: user.id, username: user.username, displayName: user.displayName, role: user.role, hue: user.hue });
  });

  router.post("/logout", async (req, res) => {
    if (req.sessionToken) await sessions.destroy(req.sessionToken);
    res.clearCookie(SESSION_COOKIE, cookieOptions);
    res.status(204).end();
  });

  // "Who is signed in?" asked by the UI on every page load: no session is a normal answer
  // (204, empty), not an error, so the browser console stays clean on the login screen.
  router.get("/me", (req, res) => {
    if (!req.user) {
      res.status(204).end();
      return;
    }
    res.json(req.user);
  });

  /** Lets a signed-in user end every other session (e.g. a till left logged in). */
  router.post("/logout-others", requireAuth, async (req, res) => {
    await sessions.destroyForUser(currentUser(req).id, req.sessionToken);
    res.status(204).end();
  });

  return router;
}
