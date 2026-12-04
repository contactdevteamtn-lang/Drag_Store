import { emitScan } from "@/lib/scan-bus";
import { useScannerRuntime, useScannerSettings } from "@/store/scanner";

/**
 * Serial barcode scanners through the Web Serial API (Chrome / Edge, secure context):
 * - USB scanners configured in "USB-COM / virtual COM port" mode;
 * - Bluetooth scanners in SPP mode (Windows exposes them as a COM port once paired).
 * Codes are read line by line (CR and/or LF terminated).
 */

// Minimal typings: Web Serial is not in TypeScript's DOM lib yet.
interface SerialPortInfo {
  usbVendorId?: number;
  usbProductId?: number;
}
interface SerialPortLike {
  open(options: { baudRate: number }): Promise<void>;
  close(): Promise<void>;
  readable: ReadableStream<Uint8Array> | null;
  getInfo(): SerialPortInfo;
}
interface SerialLike {
  requestPort(options?: object): Promise<SerialPortLike>;
  getPorts(): Promise<SerialPortLike[]>;
}

const serialApi = (): SerialLike | null =>
  typeof navigator !== "undefined" && "serial" in navigator && window.isSecureContext
    ? ((navigator as unknown as { serial: SerialLike }).serial ?? null)
    : null;

export const serialSupported = () => serialApi() !== null;

let port: SerialPortLike | null = null;
let reader: ReadableStreamDefaultReader<string> | null = null;
let closing = false;

const status = (patch: Parameters<ReturnType<typeof useScannerRuntime.getState>["set"]>[0]) =>
  useScannerRuntime.getState().set(patch);

function label(p: SerialPortLike) {
  const info = p.getInfo();
  return info.usbVendorId
    ? `USB ${info.usbVendorId.toString(16).padStart(4, "0")}:${(info.usbProductId ?? 0).toString(16).padStart(4, "0")}`
    : "COM / Bluetooth";
}

async function readLoop(p: SerialPortLike) {
  if (!p.readable) return;
  const stream = p.readable.pipeThrough(
    new TextDecoderStream() as unknown as ReadableWritablePair<string, Uint8Array>,
  );
  reader = stream.getReader();
  let buffer = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += value;
      const parts = buffer.split(/[\r\n]+/);
      buffer = parts.pop() ?? "";
      for (const line of parts) if (line.trim()) emitScan(line, "serial");
      // Some scanners send no terminator: flush a complete-looking code after a short pause.
      if (buffer && /^[0-9A-Za-z]{8,32}$/.test(buffer.trim())) {
        const pending = buffer;
        setTimeout(() => {
          if (buffer === pending) {
            emitScan(buffer, "serial");
            buffer = "";
          }
        }, 150);
      }
    }
  } catch {
    if (!closing) status({ serial: "error" });
  } finally {
    reader?.releaseLock();
    reader = null;
  }
}

async function openPort(p: SerialPortLike) {
  status({ serial: "connecting" });
  await p.open({ baudRate: useScannerSettings.getState().serialBaudRate });
  port = p;
  status({ serial: "connected", serialLabel: label(p) });
  void readLoop(p).then(() => {
    if (!closing) status({ serial: "disconnected" });
  });
}

/** Asks the user to pick the scanner's port (must be called from a click). */
export async function connectSerial() {
  const api = serialApi();
  if (!api) {
    status({ serial: "unsupported" });
    return;
  }
  try {
    await disconnectSerial();
    await openPort(await api.requestPort());
  } catch (e) {
    status({
      serial: e instanceof DOMException && e.name === "NotFoundError" ? "disconnected" : "error",
    });
  }
}

/** Reopens a port the user already granted (on page load), without any prompt. */
export async function reconnectSerial() {
  const api = serialApi();
  if (!api) {
    status({ serial: "unsupported" });
    return;
  }
  if (port) return;
  const [granted] = await api.getPorts();
  if (granted) await openPort(granted).catch(() => status({ serial: "error" }));
}

export async function disconnectSerial() {
  if (!port) return;
  closing = true;
  try {
    await reader?.cancel().catch(() => undefined);
    await port.close().catch(() => undefined);
  } finally {
    port = null;
    closing = false;
    status({ serial: "disconnected", serialLabel: "" });
  }
}
