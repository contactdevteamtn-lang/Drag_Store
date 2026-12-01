import { randomInt } from "node:crypto";

export interface RelayScan {
  seq: number;
  code: string;
  at: number;
  from: string;
}

interface Channel {
  ownerId: number;
  expiresAt: number;
  seq: number;
  scans: RelayScan[];
  waiters: Set<() => void>;
}

const TTL_MS = 12 * 3_600_000;
const MAX_CHANNELS = 200;
const KEEP_SCANS = 50;

/**
 * Lets a phone act as a wireless barcode scanner for a till.
 * The till opens a channel and shows a 6-digit pairing code; the phone (signed in to the same
 * store) sends each scanned code to that channel; the till long-polls for new codes.
 * In memory only: channels disappear when the server restarts (the till just pairs again).
 */
export class ScanRelay {
  private readonly channels = new Map<string, Channel>();

  open(ownerId: number, now = Date.now()): { code: string; expiresAt: number } {
    this.sweep(now);
    // One channel per user: re-pairing replaces the previous code.
    for (const [code, ch] of this.channels) if (ch.ownerId === ownerId) this.close(code, ownerId);
    if (this.channels.size >= MAX_CHANNELS) throw new Error("Too many scanner channels");
    let code: string;
    do code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    while (this.channels.has(code));
    const expiresAt = now + TTL_MS;
    this.channels.set(code, { ownerId, expiresAt, seq: 0, scans: [], waiters: new Set() });
    return { code, expiresAt };
  }

  exists(code: string, now = Date.now()): boolean {
    const ch = this.channels.get(code);
    return ch !== undefined && ch.expiresAt > now;
  }

  push(code: string, barcode: string, from: string, now = Date.now()): boolean {
    const ch = this.channels.get(code);
    if (!ch || ch.expiresAt <= now) return false;
    ch.seq += 1;
    ch.scans.push({ seq: ch.seq, code: barcode, at: now, from });
    if (ch.scans.length > KEEP_SCANS) ch.scans.splice(0, ch.scans.length - KEEP_SCANS);
    for (const wake of ch.waiters) wake();
    ch.waiters.clear();
    return true;
  }

  /** Scans after `after`, waiting up to `waitMs` for at least one. `null` = unknown channel or not the owner. */
  async poll(code: string, ownerId: number, after: number, waitMs: number, signal?: AbortSignal): Promise<{ seq: number; scans: RelayScan[] } | null> {
    const ch = this.channels.get(code);
    if (!ch || ch.ownerId !== ownerId || ch.expiresAt <= Date.now()) return null;
    const pending = () => ch.scans.filter((s) => s.seq > after);
    if (pending().length === 0 && waitMs > 0 && !signal?.aborted) {
      await new Promise<void>((resolve) => {
        const done = () => {
          clearTimeout(timer);
          ch.waiters.delete(done);
          signal?.removeEventListener("abort", done);
          resolve();
        };
        const timer = setTimeout(done, waitMs);
        ch.waiters.add(done);
        signal?.addEventListener("abort", done, { once: true });
      });
    }
    return { seq: ch.seq, scans: pending() };
  }

  close(code: string, ownerId: number): void {
    const ch = this.channels.get(code);
    if (!ch || ch.ownerId !== ownerId) return;
    this.channels.delete(code);
    for (const wake of ch.waiters) wake();
  }

  /** Wakes every pending long-poll (used on shutdown). */
  closeAll(): void {
    for (const ch of this.channels.values()) for (const wake of ch.waiters) wake();
    this.channels.clear();
  }

  private sweep(now: number) {
    for (const [code, ch] of this.channels) if (ch.expiresAt <= now) this.channels.delete(code);
  }
}
