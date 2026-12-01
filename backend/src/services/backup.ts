import fs from "node:fs";
import path from "node:path";
import { gunzipSync, gzipSync } from "node:zlib";
import { EJSON } from "bson";
import type { DB } from "../db/database.ts";

export interface BackupInfo {
  file: string;
  date: number;
  size: number;
}

const NAME = /^dragstore-\d{8}-\d{6}\.json\.gz$/;

function stamp(d: Date) {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

/**
 * Local backups of the MongoDB data (every collection except sessions) as gzipped Extended JSON
 * in BACKUP_DIR, keeping the newest BACKUP_KEEP files. They complement the provider's own backups
 * (e.g. MongoDB Atlas snapshots) and let the store keep a copy on its own PC / USB key.
 * The files contain password hashes: keep them private.
 */
export class BackupService {
  private timer: ReturnType<typeof setInterval> | undefined;
  private running: Promise<BackupInfo> | undefined;
  private readonly db: DB;
  private readonly dir: string;
  private readonly keep: number;

  constructor(db: DB, dir: string, keep: number) {
    this.db = db;
    this.dir = dir;
    this.keep = keep;
  }

  list(): BackupInfo[] {
    if (!fs.existsSync(this.dir)) return [];
    return fs
      .readdirSync(this.dir)
      .filter((f) => NAME.test(f))
      .map((file) => {
        const st = fs.statSync(path.join(this.dir, file));
        return { file, date: st.mtimeMs, size: st.size };
      })
      .sort((a, b) => b.date - a.date);
  }

  /** Runs one backup (concurrent calls share the same run). */
  run(): Promise<BackupInfo> {
    this.running ??= this.doRun().finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  private async doRun(): Promise<BackupInfo> {
    fs.mkdirSync(this.dir, { recursive: true });
    const collections: Record<string, unknown[]> = {};
    for (const [name, col] of Object.entries(this.db.all)) {
      collections[name] = await (col as unknown as { find: () => { toArray: () => Promise<unknown[]> } }).find().toArray();
    }
    const payload = EJSON.stringify({ format: "dragstore-backup", version: 1, createdAt: Date.now(), collections }, { relaxed: false });
    let file = `dragstore-${stamp(new Date())}.json.gz`;
    if (fs.existsSync(path.join(this.dir, file))) file = `dragstore-${stamp(new Date(Date.now() + 1000))}.json.gz`;
    const target = path.join(this.dir, file);
    fs.writeFileSync(target, gzipSync(payload), { mode: 0o600 });
    for (const old of this.list().slice(this.keep)) fs.rmSync(path.join(this.dir, old.file), { force: true });
    const st = fs.statSync(target);
    return { file, date: st.mtimeMs, size: st.size };
  }

  /** Schedules a backup every `intervalMs`, plus one shortly after start if the last one is too old. */
  start(intervalMs: number, log: (msg: string) => void = console.log) {
    if (intervalMs <= 0) return;
    const tick = () =>
      void this.run()
        .then((b) => log(`[backup] ${b.file} (${Math.round(b.size / 1024)} Ko)`))
        .catch((e: unknown) => log(`[backup] échec : ${e instanceof Error ? e.message : String(e)}`));
    const last = this.list()[0];
    if (!last || Date.now() - last.date > intervalMs) setTimeout(tick, 5_000).unref();
    this.timer = setInterval(tick, intervalMs);
    this.timer.unref();
  }

  stop() {
    if (this.timer) clearInterval(this.timer);
  }
}

/** Replaces every collection with the content of a backup file (used by `npm run restore`). */
export async function restoreBackup(db: DB, file: string): Promise<Record<string, number>> {
  const parsed = EJSON.parse(gunzipSync(fs.readFileSync(file)).toString("utf8"), { relaxed: false }) as {
    format?: string;
    collections?: Record<string, Record<string, unknown>[]>;
  };
  if (parsed.format !== "dragstore-backup" || !parsed.collections) throw new Error("Not a DragStore backup file");
  const counts: Record<string, number> = {};
  for (const [name, col] of Object.entries(db.all)) {
    const docs = parsed.collections[name] ?? [];
    const c = col as unknown as { deleteMany: (f: object) => Promise<unknown>; insertMany: (d: object[]) => Promise<unknown> };
    await c.deleteMany({});
    if (docs.length) await c.insertMany(docs);
    counts[name] = docs.length;
  }
  await db.sessions.deleteMany({});
  return counts;
}
