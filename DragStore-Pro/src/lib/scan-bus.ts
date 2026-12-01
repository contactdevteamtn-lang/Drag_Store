import { useScannerRuntime, useScannerSettings, type ScanSource } from "@/store/scanner";

/**
 * Every scan source (keyboard-mode scanner, serial scanner, paired phone, camera, manual entry)
 * publishes here. Only the most recently registered handler receives codes, so a dialog that
 * wants a barcode (e.g. the product form) takes over from the till while it is open.
 */
export type ScanHandler = (code: string, source: ScanSource) => void;

const stack: { id: number; fn: ScanHandler }[] = [];
let nextId = 1;

export function pushScanHandler(fn: ScanHandler): () => void {
  const id = nextId++;
  stack.push({ id, fn });
  return () => {
    const i = stack.findIndex((h) => h.id === id);
    if (i !== -1) stack.splice(i, 1);
  };
}

export function hasScanHandler() {
  return stack.length > 0;
}

/** Barcodes accepted by the backend: 4–32 letters/digits (EAN, UPC, Code 128…). */
export const BARCODE_RE = /^[0-9A-Za-z]{4,32}$/;

export function emitScan(raw: string, source: ScanSource): boolean {
  const code = raw.trim();
  if (!BARCODE_RE.test(code)) return false;
  useScannerRuntime.getState().set({ lastScan: { code, source, at: Date.now() } });
  const top = stack[stack.length - 1];
  if (!top) return false;
  top.fn(code, source);
  return true;
}

let audio: AudioContext | null = null;

/** Short till-style beep: high for success, low for an unknown code. */
export function beep(ok = true) {
  if (!useScannerSettings.getState().beep) return;
  try {
    audio ??= new AudioContext();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = "square";
    osc.frequency.value = ok ? 1760 : 220;
    gain.gain.value = 0.04;
    osc.connect(gain).connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + (ok ? 0.08 : 0.25));
  } catch {
    // Audio is a nicety; ignore browsers that block it.
  }
  if (!ok && "vibrate" in navigator) navigator.vibrate?.(200);
}
