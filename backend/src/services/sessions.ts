import type { DB } from "../db/database.ts";
import { newToken, sha256 } from "../lib/password.ts";
import type { SessionUser } from "../lib/types.ts";

/**
 * Opaque server-side sessions. The cookie holds a random 256-bit token; only its SHA-256 is stored,
 * so a leaked database does not leak usable sessions. Expiry slides on activity up to the TTL, and
 * MongoDB deletes expired sessions itself (TTL index on expiresAt).
 */
export class SessionStore {
  private readonly db: DB;
  private readonly ttlMs: number;

  constructor(db: DB, ttlMs: number) {
    this.db = db;
    this.ttlMs = ttlMs;
  }

  async create(userId: number, meta: { ip?: string | undefined; userAgent?: string | undefined }): Promise<{ token: string; expiresAt: number }> {
    const token = newToken();
    const now = Date.now();
    const expiresAt = now + this.ttlMs;
    await this.db.sessions.insertOne({
      _id: sha256(token),
      userId,
      createdAt: new Date(now),
      expiresAt: new Date(expiresAt),
      ip: meta.ip ?? null,
      userAgent: (meta.userAgent ?? "").slice(0, 255),
    });
    return { token, expiresAt };
  }

  /** Returns the active user for a token, or null. Refreshes the expiry (sliding window). */
  async resolve(token: string): Promise<{ user: SessionUser; expiresAt: number } | null> {
    const now = Date.now();
    const hash = sha256(token);
    const session = await this.db.sessions.findOne({ _id: hash, expiresAt: { $gt: new Date(now) } });
    if (!session) return null;
    const u = await this.db.users.findOne({ _id: session.userId, active: true });
    if (!u) return null;
    let expiresAt = session.expiresAt.getTime();
    // Only write when at least a minute has passed, to avoid a DB write on every request.
    if (now + this.ttlMs - expiresAt > 60_000) {
      expiresAt = now + this.ttlMs;
      await this.db.sessions.updateOne({ _id: hash }, { $set: { expiresAt: new Date(expiresAt) } });
    }
    return { user: { id: u._id, username: u.username, displayName: u.displayName, role: u.role, hue: u.hue }, expiresAt };
  }

  async destroy(token: string) {
    await this.db.sessions.deleteOne({ _id: sha256(token) });
  }

  /** Revokes every session of a user, optionally keeping the caller's current one. */
  async destroyForUser(userId: number, exceptToken?: string) {
    await this.db.sessions.deleteMany(exceptToken ? { userId, _id: { $ne: sha256(exceptToken) } } : { userId });
  }

  async destroyAll() {
    await this.db.sessions.deleteMany({});
  }
}
