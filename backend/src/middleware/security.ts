import type { ErrorRequestHandler, RequestHandler } from "express";
import { z } from "zod";
import { HttpError, badRequest, forbidden } from "../lib/errors.ts";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * CSRF defence in depth (on top of the SameSite=Strict session cookie):
 *  1. state-changing requests must carry JSON (an HTML <form> cannot send application/json cross-site);
 *  2. if the browser sends Origin, it must be this server's host or an allow-listed origin.
 *     The host is compared, not the scheme: behind an HTTPS proxy (Render…) the app may see
 *     http while the browser says https. A cross-site page can never have this server's host.
 */
export function csrfGuard(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, _res, next) => {
    if (SAFE_METHODS.has(req.method)) return next();
    const origin = req.headers.origin;
    if (origin) {
      if (!allowed.has(origin) && originHost(origin) !== req.get("host")) {
        return next(forbidden("Origine non autorisée"));
      }
    }
    const hasBody = Number(req.headers["content-length"] ?? 0) > 0 || req.headers["transfer-encoding"] !== undefined;
    if (hasBody && !req.is("application/json")) return next(new HttpError(415, "UNSUPPORTED_MEDIA_TYPE", "JSON attendu"));
    next();
  };
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null;
  }
}

/** Explicit CORS for allow-listed origins only (credentials allowed). Same-origin needs none of this. */
export function cors(allowedOrigins: string[]): RequestHandler {
  const allowed = new Set(allowedOrigins);
  return (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && allowed.has(origin)) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Credentials", "true");
      res.setHeader("Vary", "Origin");
      if (req.method === "OPTIONS") {
        res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,DELETE");
        res.setHeader("Access-Control-Allow-Headers", "Content-Type");
        res.setHeader("Access-Control-Max-Age", "600");
        res.status(204).end();
        return;
      }
    }
    next();
  };
}

/** Parses `data` with a zod schema or throws a 400 with field-level details. */
export function parse<T extends z.ZodType>(schema: T, data: unknown): z.output<T> {
  const result = schema.safeParse(data);
  if (!result.success) {
    const details = result.error.issues.map((i) => ({ path: i.path.join("."), message: i.message }));
    throw badRequest("VALIDATION_ERROR", "Données invalides", details);
  }
  return result.data;
}

export const idParam = z.object({ id: z.coerce.number().int().positive() });

export function notFoundHandler(): RequestHandler {
  return (_req, _res, next) => next(new HttpError(404, "NOT_FOUND", "Route introuvable"));
}

/** Last middleware: maps errors to JSON. Never leaks stack traces or SQL to the client. */
export function errorHandler(log: (err: unknown) => void = console.error): ErrorRequestHandler {
  return (err, _req, res, _next) => {
    if (err instanceof HttpError) {
      res.status(err.status).json({ error: { code: err.code, message: err.message, ...(err.details ? { details: err.details } : {}) } });
      return;
    }
    // Body-parser errors (malformed JSON, payload too large) carry a status.
    const status = typeof err === "object" && err !== null && "status" in err ? Number((err as { status: unknown }).status) : 500;
    if (status === 400 || status === 413) {
      res.status(status).json({ error: { code: status === 413 ? "PAYLOAD_TOO_LARGE" : "BAD_REQUEST", message: status === 413 ? "Requête trop volumineuse" : "Requête invalide" } });
      return;
    }
    log(err);
    res.status(500).json({ error: { code: "INTERNAL_ERROR", message: "Erreur interne du serveur" } });
  };
}
