# DragStore Pro — backend

REST API for DragStore Pro: Express 5, MongoDB (official driver), zod validation.
It needs **Node.js 24 or newer**. TypeScript runs natively, so there is no build step.

The server runs on a PC in the store; the tills and phones connect to it over the local
network. Only this server talks to MongoDB: the browser never sees the connection string,
and every read and write goes through the authenticated, validated API.

## Quick start

```sh
npm install
# edit .env: set MONGODB_URI (and MONGODB_DB if you want another database name)
npm run dev              # http://127.0.0.1:4000
```

### MongoDB

- **MongoDB Atlas (recommended)**: Database → Connect → Drivers, copy the `mongodb+srv://`
  string into `MONGODB_URI` with your database user's password. Atlas is a replica set, so
  checkouts, cancellations and repayments run in **transactions**.
- **Local MongoDB**: `MONGODB_URI=mongodb://127.0.0.1:27017`. A standalone server has no
  transactions; the API still works and still uses guarded updates (stock never goes below
  zero), but a replica set is recommended for production.
- On start the server creates the collections and indexes it needs (unique barcode, username and
  invoice number; TTL index that deletes expired sessions).
- If the shop's internet connection drops, a cloud database (Atlas) cannot be reached and sales
  stop. For a shop with an unreliable connection, run MongoDB on the store PC instead.

Collections: `settings`, `categories`, `products`, `users`, `sessions`, `sales` (lines embedded),
`movements`, `activity`, `customers`, `customerPayments`, `counters` (sequential ids).

On the first start with an empty database:

- **development** (`SEED_DEMO` defaults to true): a demo droguerie with 43 products in 8
  categories, 6 credit customers and 90 days of history. Demo logins: admin `admin123`,
  sellers PIN `1234` / `5678`.
- **production** (`NODE_ENV=production`): an empty store with one admin account. `ADMIN_PASSWORD`
  is required (10 characters minimum).

## Production

```sh
cd ../DragStore-Pro && npm ci && npm run build      # builds the UI into DragStore-Pro/dist
cd ../backend && npm ci --omit=dev
# .env: NODE_ENV=production, MONGODB_URI=…, ADMIN_PASSWORD=… (first start only), HOST=0.0.0.0
npm start
```

The server then serves the UI at `/` and the API at `/api` on one port. Put it behind HTTPS
(Caddy or nginx with `TRUST_PROXY=true`) whenever the network is not fully trusted. Only on a
closed store LAN without TLS should you set `COOKIE_SECURE=false`.

### Backups

Atlas keeps its own snapshots (depending on your plan). On top of that, the server writes a local
copy once a day into `data/backups/` (`dragstore-YYYYMMDD-HHMMSS.json.gz`, every collection except
sessions), keeping the 14 newest files (`BACKUP_INTERVAL_HOURS`, `BACKUP_KEEP`, `BACKUP_DIR`).
Admins can also run one from **Settings → Data**. The files contain password hashes: keep them
private. To restore (this replaces all current data):

```sh
npm run restore -- data/backups/dragstore-20261130-140000.json.gz --yes
```

### HTTPS (needed for phone cameras)

Browsers only allow the camera on `https://` pages or on `http://localhost`. USB and Bluetooth
scanners work over plain HTTP; phone cameras on the LAN need HTTPS. The simplest way is to let
this server serve HTTPS itself:

```sh
# once, on the store PC (https://github.com/FiloSottile/mkcert, e.g. winget install FiloSottile.mkcert)
mkcert -install
mkcert 192.168.1.10 localhost        # use the PC's LAN address
# then in backend/.env
HTTPS_CERT_FILE=./192.168.1.10+1.pem
HTTPS_KEY_FILE=./192.168.1.10+1-key.pem
```

Install mkcert's root certificate on the phones (`mkcert -CAROOT` shows where it is), or accept
the browser warning once. With HTTPS on, the session cookie is `Secure` automatically.

All settings are documented in `backend/.env` (kept out of Git: it holds the MongoDB password).

## Security model

| Concern | Measure |
| --- | --- |
| Database | Only the server holds `MONGODB_URI` (in `.env`, never sent to the browser, host only in logs). Use a dedicated Atlas user with `readWrite` on this database only, restrict Network Access to the store's IP, keep TLS (`mongodb+srv://`). Every request body is validated by zod before it reaches a query, so objects such as `{ "$ne": "" }` are rejected (no NoSQL injection), and updates list their fields explicitly. |
| Authentication | Opaque 256-bit session token in an `HttpOnly`, `SameSite=Strict` cookie (`Secure` in production). Only its SHA-256 is stored. Sliding expiry (default 12 h). Server-side logout. |
| Passwords / PINs | scrypt (N=16384) with a per-user salt. Constant-time comparison. A dummy hash runs for unknown users so timing does not reveal which accounts exist. |
| Credit | A credit sale needs an existing, active customer. The server computes the amount put on account and enforces the customer's credit limit. Repayments cannot exceed what is owed. Sellers can open accounts and record repayments, but cannot set credit limits, edit or delete customers, or cancel a repayment. |
| Discounts | Sellers are capped by the store setting "max seller discount" (default 10 %), checked server-side on each line and on the global discount. |
| Phone scanner relay | Pairing codes are 6 random digits, valid 12 h, kept in memory. Only signed-in users can send codes, and only the till that opened the channel can read it. Codes are validated (4–32 letters/digits). |
| Brute force | Per account: locked after 5 failures, and the lock doubles each time (1 min up to 30 min). Per IP: 20 failures. Plus 30 login requests per minute per IP and 600 API requests per minute per IP. |
| Authorisation | Every route sits behind `requireAuth` or `requireAdmin`. Sellers never receive purchase prices or cost. An admin cannot delete or demote themselves, and the last admin is protected. |
| Session revocation | Changing a user's PIN, password, role, username or active flag ends that user's other sessions. Deleting a user removes their sessions. Resetting the demo ends every session. |
| Tampering | Checkout accepts only product ids, quantities and discounts. The server re-prices from the database, checks stock inside a MongoDB transaction with a guarded decrement (`stock >= qty` in the update filter, so stock can never go negative even across tills), and refuses insufficient cash. |
| CSRF | SameSite=Strict, a JSON-only body on writes (415 otherwise), and an `Origin` allow-list. |
| Input | zod schemas on every body and parameter, with length limits. The image field only accepts PNG/JPEG/WebP data URLs (400 KB max). JSON bodies are capped at 600 KB. SQL always uses bound parameters. |
| Headers | helmet with a strict CSP (`script-src 'self'`, `frame-ancestors 'none'`), `nosniff`, `Referrer-Policy`, a Permissions-Policy that allows only the camera, `Cache-Control: no-store` on the API. |
| Errors | JSON errors with stable codes. Stack traces and SQL never reach the client. |

## API

All routes are under `/api`. Writes take `Content-Type: application/json`.

| Method | Path | Access |
| --- | --- | --- |
| GET | `/health` | public |
| GET | `/auth/profiles` | public (id, display name, role, colour only) |
| POST | `/auth/login` `{ userId, secret }` or `{ username, secret }` | public |
| POST | `/auth/logout`, `/auth/logout-others` | signed in |
| GET | `/auth/me` | signed in |
| GET | `/settings`, `/categories` | signed in |
| PUT | `/settings` | admin |
| GET | `/products[?active=1]`, `/products/:id`, `/products/barcode/:code` | signed in |
| POST, PUT, DELETE | `/products`, `/products/:id` | admin |
| GET / POST | `/products/:id/movements`, `/products/:id/stock` | admin |
| GET | `/sales?from=&to=` (epoch ms, 400 days max), `/sales/:id` | signed in |
| POST | `/sales` `{ lines:[{productId,qty,discountPct}], globalDiscountPct, paymentMethod: cash\|card\|credit, cashReceived, customerId? }` | signed in |
| POST | `/sales/:id/cancel` `{ reason }` | admin |
| GET | `/customers`, `/customers/:id` (with credit sales and repayments) | signed in |
| POST | `/customers` (sellers: no credit limit) | signed in |
| PUT, DELETE | `/customers/:id` (delete only without history) | admin |
| POST | `/customers/:id/payments` `{ amount, method, note }` | signed in |
| DELETE | `/customers/:id/payments/:paymentId` | admin |
| GET | `/alerts` (out of stock, low stock, old unpaid credit) | signed in |
| POST, GET, DELETE | `/scan-relay`, `/scan-relay/:code`, `/scan-relay/:code/scans` (phone scanner) | signed in |
| GET | `/server-info` (LAN addresses, for the phone pairing QR code) | signed in |
| GET, POST | `/admin/backups` (list, back up now) | admin |
| GET, POST, PUT, DELETE | `/users`, `/users/:id` | admin |
| GET | `/activity?limit=`, `/admin/stats` | admin |
| POST | `/admin/wipe`, `/admin/reset-demo` (only when `ALLOW_DEMO_RESET`) | admin |

## Scripts

`npm run dev` (watch mode) · `npm start` · `npm run typecheck` · `npm test` (integration tests on
an in-memory database)
