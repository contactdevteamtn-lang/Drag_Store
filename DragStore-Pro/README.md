# DragStore Pro — frontend

Point-of-sale and back-office UI for a Tunisian droguerie (FR / AR, RTL): sales (cash, card,
customer credit), stock, invoices, customer accounts, notifications, themes.
It talks to the Node API in [`../backend`](../backend).

## Development

```sh
# 1. start the API (terminal 1)
cd ../backend && npm install && npm run dev

# 2. start the UI (terminal 2)
npm install
npm run dev          # http://localhost:5173 — /api is proxied to http://127.0.0.1:4000
```

Set `API_PROXY_TARGET` if the API runs elsewhere.

## Scripts

| Script              | What it does                                        |
| ------------------- | --------------------------------------------------- |
| `npm run dev`       | Vite dev server with the API proxy                  |
| `npm run dev:lan`   | Same, reachable from phones on the LAN (`/scanner`) |
| `npm run build`     | Type-check, then build static files into `dist/`    |
| `npm run typecheck` | `tsc --noEmit`                                      |
| `npm run lint`      | ESLint + Prettier rules                             |
| `npm test`          | Vitest tests (maths, login page, scan bus, CSV…)    |

## Production

`npm run build`, then let the backend serve `dist/` (its default `STATIC_DIR`). UI and API share
one origin, so the session cookie stays `SameSite=Strict` and no CORS is needed.

On Windows, run the tests from PowerShell or cmd: Vitest can load itself twice when Git Bash
starts it from a `C:/` path while modules resolve as `c:/`.

See [AGENTS.md](AGENTS.md) for the architecture rules.
