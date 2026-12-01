import fs from "node:fs";
import http from "node:http";
import https from "node:https";
import { createApp } from "./app.ts";
import { loadConfig } from "./config.ts";
import { openDatabase } from "./db/database.ts";
import { ensureInitialData } from "./db/seed.ts";
import { BackupService } from "./services/backup.ts";
import { ScanRelay } from "./services/scan-relay.ts";

async function main() {
  const config = loadConfig();
  const db = await openDatabase(config.mongoUri, config.mongoDb);
  if (!db.transactions) {
    console.warn("[dragstore] MongoDB is not a replica set: writes run without transactions. Use MongoDB Atlas or a replica set in production.");
  }
  await ensureInitialData(db, config);

  const backups = new BackupService(db, config.backupDir, config.backupKeep);
  const relay = new ScanRelay();
  const app = createApp(config, db, { backups, relay });
  const server = config.https
    ? https.createServer({ cert: fs.readFileSync(config.https.certFile), key: fs.readFileSync(config.https.keyFile) }, app)
    : http.createServer(app);
  const scheme = config.https ? "https" : "http";
  server.listen(config.port, config.host, () => {
    console.log(`[dragstore] listening on ${scheme}://${config.host}:${config.port} (${config.env})`);
    console.log(`[dragstore] database: MongoDB ${redactUri(config.mongoUri)} / ${config.mongoDb}`);
    if (config.env === "production" && !config.cookieSecure) {
      console.warn("[dragstore] COOKIE_SECURE=false: session cookies are sent over plain HTTP. Use HTTPS outside a trusted LAN.");
    }
  });
  server.headersTimeout = 20_000;
  server.requestTimeout = 40_000; // > the 25 s scanner long-poll
  backups.start(config.backupIntervalMs);
  if (config.backupIntervalMs > 0) console.log(`[dragstore] backups: ${config.backupDir} (every ${config.backupIntervalMs / 3_600_000} h, keep ${config.backupKeep})`);

  const shutdown = (signal: string) => {
    console.log(`[dragstore] ${signal} received, shutting down`);
    backups.stop();
    relay.closeAll();
    server.close(() => {
      void db.close().finally(() => process.exit(0));
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

/** Host only: never print the user name or password of the connection string. */
function redactUri(uri: string) {
  try {
    return new URL(uri).host;
  } catch {
    return "(uri)";
  }
}

main().catch((err: unknown) => {
  console.error("[dragstore] fatal:", err instanceof Error ? err.message : err);
  process.exit(1);
});
