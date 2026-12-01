import { Router } from "express";
import { z } from "zod";
import { notFound } from "../lib/errors.ts";
import { currentUser } from "../middleware/auth.ts";
import { parse } from "../middleware/security.ts";
import type { ScanRelay } from "../services/scan-relay.ts";

const codeParam = z.object({ code: z.string().regex(/^\d{6}$/) });
const pollQuery = z.object({
  after: z.coerce.number().int().min(0).default(0),
  wait: z.coerce.number().int().min(0).max(25).default(25),
});
const scanBody = z.object({ barcode: z.string().trim().regex(/^[0-9A-Za-z]{4,32}$/, "barcodeFormat") });

export function scanRelayRouter(relay: ScanRelay) {
  const router = Router();

  // Till: open a channel and display its pairing code.
  router.post("/", (req, res) => {
    res.status(201).json(relay.open(currentUser(req).id));
  });

  // Phone: check a pairing code before scanning.
  router.get("/:code", (req, res) => {
    const { code } = parse(codeParam, req.params);
    if (!relay.exists(code)) throw notFound("Code d'appairage inconnu ou expiré");
    res.json({ ok: true });
  });

  // Phone: send one scanned code.
  router.post("/:code/scans", (req, res) => {
    const { code } = parse(codeParam, req.params);
    const { barcode } = parse(scanBody, req.body);
    if (!relay.push(code, barcode, currentUser(req).displayName)) throw notFound("Code d'appairage inconnu ou expiré");
    res.status(204).end();
  });

  // Till: long-poll for new codes (up to `wait` seconds).
  router.get("/:code/scans", async (req, res) => {
    const { code } = parse(codeParam, req.params);
    const { after, wait } = parse(pollQuery, req.query);
    const abort = new AbortController();
    res.on("close", () => abort.abort());
    const result = await relay.poll(code, currentUser(req).id, after, wait * 1000, abort.signal);
    if (!result) throw notFound("Canal scanner fermé");
    if (!res.writableEnded && !abort.signal.aborted) res.json(result);
  });

  router.delete("/:code", (req, res) => {
    const { code } = parse(codeParam, req.params);
    relay.close(code, currentUser(req).id);
    res.status(204).end();
  });

  return router;
}
