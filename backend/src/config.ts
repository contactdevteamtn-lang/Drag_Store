import path from "node:path";
import { z } from "zod";

const bool = z
  .enum(["true", "false", "1", "0", ""])
  .optional()
  .transform((v) => (v === undefined || v === "" ? undefined : v === "true" || v === "1"));

const schema = z.object({
  NODE_ENV: z.enum(["development", "production", "test"]).optional(),
  HOST: z.string().optional(),
  PORT: z.coerce.number().int().min(0).max(65535).default(4000),
  MONGODB_URI: z
    .string()
    .trim()
    .regex(/^mongodb(\+srv)?:\/\/\S+$/, "must start with mongodb:// or mongodb+srv://"),
  MONGODB_DB: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9_-]{1,38}$/)
    .default("dragstore"),
  CORS_ORIGINS: z.string().default(""),
  SESSION_TTL_HOURS: z.coerce.number().positive().max(24 * 30).default(12),
  COOKIE_SECURE: bool,
  TRUST_PROXY: bool,
  SEED_DEMO: bool,
  ADMIN_USERNAME: z.string().trim().default("admin"),
  ADMIN_PASSWORD: z.string().default(""),
  ALLOW_DEMO_RESET: bool,
  STATIC_DIR: z.string().default("../DragStore/dist"),
  BACKUP_DIR: z.string().default("./data/backups"),
  BACKUP_INTERVAL_HOURS: z.coerce.number().min(0).max(24 * 30).default(24),
  BACKUP_KEEP: z.coerce.number().int().min(1).max(365).default(14),
  HTTPS_CERT_FILE: z.string().default(""),
  HTTPS_KEY_FILE: z.string().default(""),
});

export type Config = {
  env: "development" | "production" | "test";
  host: string;
  port: number;
  mongoUri: string;
  mongoDb: string;
  corsOrigins: string[];
  sessionTtlMs: number;
  cookieSecure: boolean;
  trustProxy: boolean;
  seedDemo: boolean;
  adminUsername: string;
  adminPassword: string;
  allowDemoReset: boolean;
  staticDir: string;
  backupDir: string;
  /** 0 disables automatic backups. */
  backupIntervalMs: number;
  backupKeep: number;
  /** Serve HTTPS directly (needed for phone cameras on the LAN). Both files or neither. */
  https: { certFile: string; keyFile: string } | null;
};

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // MONGO_URI is accepted as an alias (a common name in tutorials).
  const parsed = schema.safeParse({ ...env, MONGODB_URI: env.MONGODB_URI || env.MONGO_URI });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  - ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment configuration:\n${issues}`);
  }
  const e = parsed.data;
  // Hosted platforms (Render…) put the app behind an HTTPS proxy and route to 0.0.0.0:$PORT.
  const hosted = Boolean(env.RENDER);
  const nodeEnv = e.NODE_ENV ?? (hosted ? "production" : "development");
  const prod = nodeEnv === "production";
  if (Boolean(e.HTTPS_CERT_FILE) !== Boolean(e.HTTPS_KEY_FILE)) {
    throw new Error("Invalid environment configuration: set both HTTPS_CERT_FILE and HTTPS_KEY_FILE, or neither.");
  }
  const https = e.HTTPS_CERT_FILE ? { certFile: path.resolve(e.HTTPS_CERT_FILE), keyFile: path.resolve(e.HTTPS_KEY_FILE) } : null;
  return {
    env: nodeEnv,
    host: e.HOST ?? (hosted ? "0.0.0.0" : "127.0.0.1"),
    port: e.PORT,
    mongoUri: e.MONGODB_URI,
    mongoDb: e.MONGODB_DB,
    corsOrigins: e.CORS_ORIGINS.split(",").map((s) => s.trim().replace(/\/+$/, "")).filter(Boolean),
    sessionTtlMs: e.SESSION_TTL_HOURS * 3_600_000,
    cookieSecure: e.COOKIE_SECURE ?? (prod || https !== null),
    trustProxy: e.TRUST_PROXY ?? hosted,
    seedDemo: e.SEED_DEMO ?? !prod,
    adminUsername: e.ADMIN_USERNAME.toLowerCase(),
    adminPassword: e.ADMIN_PASSWORD,
    allowDemoReset: e.ALLOW_DEMO_RESET ?? !prod,
    staticDir: path.resolve(e.STATIC_DIR),
    backupDir: path.resolve(e.BACKUP_DIR),
    backupIntervalMs: nodeEnv === "test" ? 0 : e.BACKUP_INTERVAL_HOURS * 3_600_000,
    backupKeep: e.BACKUP_KEEP,
    https,
  };
}
