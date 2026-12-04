import { useEffect, useRef } from "react";
import { emitScan, hasScanHandler, pushScanHandler, type ScanHandler } from "@/lib/scan-bus";

/** AZERTY layouts emit these characters for the top digit row when a scanner "types" digits. */
const AZERTY_DIGITS: Record<string, string> = {
  "&": "1",
  é: "2",
  '"': "3",
  "'": "4",
  "(": "5",
  "-": "6",
  è: "7",
  _: "8",
  ç: "9",
  à: "0",
};

function keyToChar(e: KeyboardEvent): string | null {
  if (/^(Digit|Numpad)\d$/.test(e.code)) return e.code.slice(-1);
  if (e.key.length !== 1) return null;
  const mapped = AZERTY_DIGITS[e.key];
  if (mapped) return mapped;
  return /^[0-9A-Za-z]$/.test(e.key) ? e.key : null;
}

/**
 * Removes the scanned characters that a keyboard-mode scanner typed into the focused field
 * (e.g. the search box or a product name), using the native setter so React sees the change.
 */
function stripFromFocusedInput(code: string) {
  const el = document.activeElement;
  if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) || el.readOnly) return;
  if (!el.value.endsWith(code)) return;
  const proto =
    el instanceof HTMLInputElement ? HTMLInputElement.prototype : HTMLTextAreaElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, el.value.slice(0, -code.length));
  el.dispatchEvent(new Event("input", { bubbles: true }));
}

/**
 * Global listener for scanners in keyboard mode (USB or Bluetooth HID "keyboard wedge").
 * Detects bursts of fast keystrokes ending with Enter (or a short pause) and publishes them on
 * the scan bus. Installed once by <ScannerHost />.
 */
export function useKeyboardScanner(options: {
  enabled: boolean;
  maxInterval: number;
  minLength?: number;
}) {
  const { enabled, maxInterval, minLength = 6 } = options;

  useEffect(() => {
    if (!enabled) return;
    let buffer = "";
    let fastCount = 0;
    let last = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const flush = () => {
      const code = buffer;
      const looksScanned = fastCount >= minLength - 1;
      buffer = "";
      fastCount = 0;
      if (code.length >= minLength && looksScanned && hasScanHandler()) {
        stripFromFocusedInput(code);
        return emitScan(code, "hid");
      }
      return false;
    };

    const handler = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const now = performance.now();
      const delta = now - last;
      last = now;
      if (delta > maxInterval) {
        buffer = "";
        fastCount = 0;
      }
      if (e.key === "Enter") {
        if (timer) clearTimeout(timer);
        if (flush()) {
          e.preventDefault();
          e.stopPropagation();
        }
        return;
      }
      const char = keyToChar(e);
      if (!char) return;
      if (buffer.length > 0 && delta <= maxInterval) fastCount += 1;
      buffer += char;
      if (timer) clearTimeout(timer);
      // Scanners configured without an Enter suffix: flush after a short silence.
      timer = setTimeout(() => {
        if (buffer.length >= 8) flush();
      }, maxInterval + 80);
    };

    window.addEventListener("keydown", handler, true);
    return () => {
      window.removeEventListener("keydown", handler, true);
      if (timer) clearTimeout(timer);
    };
  }, [enabled, minLength, maxInterval]);
}

/**
 * Receives barcodes from every configured source (keyboard-mode or serial scanner, paired phone,
 * camera, manual entry) while `enabled`. The most recently enabled consumer wins.
 */
export function useScanInput(onScan: ScanHandler, options: { enabled?: boolean } = {}) {
  const { enabled = true } = options;
  const ref = useRef(onScan);
  ref.current = onScan;
  useEffect(() => {
    if (!enabled) return;
    return pushScanHandler((code, source) => ref.current(code, source));
  }, [enabled]);
}
