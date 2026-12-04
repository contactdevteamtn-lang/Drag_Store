import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/**
 * Scanner configuration of THIS device (a till PC or a phone), kept in localStorage.
 *
 * - hid: USB or Bluetooth scanners in keyboard mode (the most common). They "type" the code
 *   very fast, followed by Enter; we tell them apart from a human by the typing speed.
 * - serial: scanners in serial mode: USB-COM (virtual COM port) or Bluetooth SPP (Windows
 *   creates a COM port when pairing). Uses the Web Serial API (Chrome / Edge).
 * - camera: the device's own camera (phone, tablet or webcam).
 * - phone: a phone used as a wireless scanner for this till (pairing code).
 */
export interface ScannerSettings {
  hidEnabled: boolean;
  /** Max delay between two characters of a scan (ms). Raise it for slow Bluetooth scanners. */
  hidMaxInterval: number;
  serialEnabled: boolean;
  serialBaudRate: number;
  cameraEnabled: boolean;
  cameraFacing: "environment" | "user";
  phoneEnabled: boolean;
  beep: boolean;
}

interface ScannerState extends ScannerSettings {
  update: (patch: Partial<ScannerSettings>) => void;
}

export const DEFAULT_SCANNER: ScannerSettings = {
  hidEnabled: true,
  hidMaxInterval: 45,
  serialEnabled: false,
  serialBaudRate: 9600,
  cameraEnabled: true,
  cameraFacing: "environment",
  phoneEnabled: true,
  beep: true,
};

export const useScannerSettings = create<ScannerState>()(
  persist(
    (set) => ({
      ...DEFAULT_SCANNER,
      update: (patch) => set(patch),
    }),
    { name: "dragstore-scanner", version: 1 },
  ),
);

/** Runtime status of the scan sources (not persisted, except the phone pairing for this tab). */
export type ScanSource = "hid" | "serial" | "phone" | "camera" | "manual";

interface ScannerRuntime {
  serial: "unsupported" | "disconnected" | "connecting" | "connected" | "error";
  serialLabel: string;
  phoneCode: string | null;
  phoneStatus: "idle" | "waiting" | "error";
  phoneLastAt: number | null;
  lastScan: { code: string; source: ScanSource; at: number } | null;
  set: (patch: Partial<Omit<ScannerRuntime, "set">>) => void;
}

export const useScannerRuntime = create<ScannerRuntime>()(
  persist(
    (set) => ({
      serial: "disconnected",
      serialLabel: "",
      phoneCode: null,
      phoneStatus: "idle",
      phoneLastAt: null,
      lastScan: null,
      set: (patch) => set(patch),
    }),
    {
      name: "dragstore-scanner-pairing",
      storage: createJSONStorage(() => sessionStorage),
      partialize: (s) => ({ phoneCode: s.phoneCode }),
    },
  ),
);
