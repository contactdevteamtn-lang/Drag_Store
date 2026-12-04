import fs from "node:fs";
import path from "node:path";
import express from "express";
import helmet from "helmet";
import type { Config } from "./config.ts";
import type { DB } from "./db/database.ts";
import { loadSession, requireAdmin, requireAuth } from "./middleware/auth.ts";
import { cors, csrfGuard, errorHandler, notFoundHandler } from "./middleware/security.ts";
import { rateLimit } from "./middleware/rate-limit.ts";
import { authRouter } from "./routes/auth.ts";
import { productsRouter } from "./routes/products.ts";
import { salesRouter } from "./routes/sales.ts";
import { storeRouter } from "./routes/store.ts";
import { usersRouter } from "./routes/users.ts";
import { customersRouter } from "./routes/customers.ts";
import { scanRelayRouter } from "./routes/scan-relay.ts";
import { BackupService } from "./services/backup.ts";
import { ScanRelay } from "./services/scan-relay.ts";
import { SessionStore } from "./services/sessions.ts";

export interface AppServices {
  backups: BackupService;
  relay: ScanRelay;
}

export function createApp(config: Config, db: DB, services: Partial<AppServices> = {}) {
  const app = express();
  const sessions = new SessionStore(db, config.sessionTtlMs);
  const backups = services.backups ?? new BackupService(db, config.backupDir, config.backupKeep);
  const relay = services.relay ?? new ScanRelay();

  app.disable("x-powered-by");
  app.set("trust proxy", config.trustProxy ? 1 : false);
  app.set("json spaces", 0);

  app.use(
    helmet({
      contentSecurityPolicy: {
        useDefaults: true,
        directives: {
          "default-src": ["'self'"],
          "script-src": ["'self'"],
          // Inline styles: Radix/recharts set style attributes and the print host injects @page rules.
          "style-src": ["'self'", "'unsafe-inline'"],
          // Fonts are bundled (@fontsource): the UI works with no internet access at all.
          "font-src": ["'self'", "data:"],
          "img-src": ["'self'", "data:", "blob:"],
          "media-src": ["'self'", "blob:"],
          "connect-src": ["'self'"],
          "worker-src": ["'self'", "blob:"],
          "frame-ancestors": ["'none'"],
          "form-action": ["'self'"],
          "object-src": ["'none'"],
          "upgrade-insecure-requests": config.cookieSecure ? [] : null,
        },
      },
      // Plain-HTTP LAN deployments must not be pinned to HTTPS.
      strictTransportSecurity: config.cookieSecure,
      crossOriginEmbedderPolicy: false,
    }),
  );
  // Camera is needed for barcode scanning; everything else is off.
  app.use((_req, res, next) => {
    res.setHeader("Permissions-Policy", "camera=(self), microphone=(), geolocation=(), payment=(), usb=()");
    next();
  });

  // ---------- API ----------
  const api = express.Router();
  api.use((_req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    next();
  });
  api.use(cors(config.corsOrigins));
  api.use(express.json({ limit: "600kb", strict: true }));
  api.use(csrfGuard(config.corsOrigins));
  api.use(rateLimit({ windowMs: 60_000, max: 600 }));
  api.use(loadSession(sessions));

  api.get("/health", async (_req, res) => {
    await db.db.command({ ping: 1 });
    res.json({ status: "ok" });
  });
  api.use("/auth", authRouter({
      db,
      sessions,
      cookieSecure: config.cookieSecure,
      sessionTtlMs: config.sessionTtlMs,
      crossSite: config.corsOrigins.length > 0,
    }));
  api.use("/products", requireAuth, productsRouter(db));
  api.use("/sales", requireAuth, salesRouter(db));
  api.use("/customers", requireAuth, customersRouter(db));
  api.use("/scan-relay", requireAuth, scanRelayRouter(relay));
  api.use("/users", requireAdmin, usersRouter(db, sessions));
  api.use("/", requireAuth, storeRouter({ db, allowDemoReset: config.allowDemoReset, backups }));
  api.use(notFoundHandler());

  app.use("/api", api);

  // ---------- Built frontend (single origin: no CORS, strict cookies) ----------
  const indexFile = path.join(config.staticDir, "index.html");
  if (fs.existsSync(indexFile)) {
    app.use(
      express.static(config.staticDir, {
        index: false,
        dotfiles: "ignore",
        setHeaders: (res, file) => {
          if (file.includes(`${path.sep}assets${path.sep}`)) res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
        },
      }),
    );
    // SPA fallback for client-side routes.
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res.setHeader("Cache-Control", "no-cache");
      res.sendFile(indexFile);
    });
  } else {
    // No built UI: explain instead of a bare "Cannot GET /".
    app.get(/^\/(?!api\/).*/, (_req, res) => {
      res
        .status(404)
        .type("text/plain; charset=utf-8")
        .send(
          "DragStore API OK — interface non buildée.\n" +
            "Développement : lancez le frontend (cd DragStore && npm run dev) puis ouvrez http://localhost:5173\n" +
            `Production : cd DragStore && npm run build (dossier attendu : ${config.staticDir})\n`,
        );
    });
  }

  app.use(errorHandler());
  return app;
}
