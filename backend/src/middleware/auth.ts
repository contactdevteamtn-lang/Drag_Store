import type { NextFunction, Request, RequestHandler, Response } from "express";
import { forbidden, unauthorized } from "../lib/errors.ts";
import type { SessionUser } from "../lib/types.ts";
import type { SessionStore } from "../services/sessions.ts";

export const SESSION_COOKIE = "ds_sid";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: SessionUser;
      sessionToken?: string;
    }
  }
}

/** Minimal cookie parser (avoids a dependency); returns only the session cookie. */
export function readSessionCookie(req: Request): string | undefined {
  const header = req.headers.cookie;
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() === SESSION_COOKIE) {
      const value = part.slice(idx + 1).trim();
      return /^[A-Za-z0-9_-]{20,100}$/.test(value) ? value : undefined;
    }
  }
  return undefined;
}

/** Attaches req.user when a valid session cookie is present. Never rejects. */
export function loadSession(sessions: SessionStore): RequestHandler {
  return async (req, _res, next) => {
    const token = readSessionCookie(req);
    if (token) {
      const found = await sessions.resolve(token);
      if (found) {
        req.user = found.user;
        req.sessionToken = token;
      }
    }
    next();
  };
}

export function requireAuth(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized());
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction) {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== "admin") return next(forbidden("Réservé à l'administrateur"));
  next();
}

/** Narrowing helper for handlers mounted behind requireAuth. */
export function currentUser(req: Request): SessionUser {
  if (!req.user) throw unauthorized();
  return req.user;
}
