import type { RequestHandler } from "express";
import { HttpError } from "../lib/errors.ts";

/** Fixed-window in-memory rate limiter (single process — fine for a store server). */
export function rateLimit(opts: { windowMs: number; max: number; key?: (req: Parameters<RequestHandler>[0]) => string }): RequestHandler {
  const hits = new Map<string, { count: number; resetAt: number }>();
  let lastSweep = Date.now();
  return (req, res, next) => {
    const now = Date.now();
    if (now - lastSweep > opts.windowMs) {
      for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
      lastSweep = now;
    }
    const key = opts.key ? opts.key(req) : (req.ip ?? "unknown");
    let entry = hits.get(key);
    if (!entry || entry.resetAt <= now) {
      entry = { count: 0, resetAt: now + opts.windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    res.setHeader("RateLimit-Limit", String(opts.max));
    res.setHeader("RateLimit-Remaining", String(Math.max(0, opts.max - entry.count)));
    if (entry.count > opts.max) {
      res.setHeader("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      next(new HttpError(429, "RATE_LIMITED", "Trop de requêtes, réessayez plus tard"));
      return;
    }
    next();
  };
}

/**
 * Brute-force protection for logins, keyed per account AND per client IP.
 * After `maxFailures` consecutive failures the key is locked; each further lock doubles (capped).
 * A 4-digit PIN has only 10 000 combinations, so this is what makes PINs viable.
 */
export class LoginThrottle {
  private readonly state = new Map<string, { failures: number; lockedUntil: number; locks: number; lastFailure: number }>();
  private readonly maxFailures: number;
  private readonly baseLockMs: number;
  private readonly maxLockMs: number;

  constructor(maxFailures = 5, baseLockMs = 60_000, maxLockMs = 30 * 60_000) {
    this.maxFailures = maxFailures;
    this.baseLockMs = baseLockMs;
    this.maxLockMs = maxLockMs;
  }

  /** Milliseconds remaining on a lock for any of the keys, or 0. */
  lockedFor(keys: string[]): number {
    const now = Date.now();
    return Math.max(0, ...keys.map((k) => (this.state.get(k)?.lockedUntil ?? 0) - now));
  }

  fail(keys: string[]) {
    const now = Date.now();
    for (const k of keys) {
      const s = this.state.get(k) ?? { failures: 0, lockedUntil: 0, locks: 0, lastFailure: 0 };
      // Forget old failures after an hour of quiet.
      if (now - s.lastFailure > 3_600_000) {
        s.failures = 0;
        s.locks = 0;
      }
      s.failures += 1;
      s.lastFailure = now;
      if (s.failures >= this.maxFailures) {
        s.lockedUntil = now + Math.min(this.maxLockMs, this.baseLockMs * 2 ** s.locks);
        s.locks += 1;
        s.failures = 0;
      }
      this.state.set(k, s);
    }
  }

  succeed(keys: string[]) {
    for (const k of keys) this.state.delete(k);
  }
}
