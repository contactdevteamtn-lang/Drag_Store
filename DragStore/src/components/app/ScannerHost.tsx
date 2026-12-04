import { useEffect } from "react";
import { useKeyboardScanner } from "@/hooks/useBarcodeScanner";
import { resumePhone, stopPhoneLoop } from "@/lib/phone-relay";
import { disconnectSerial, reconnectSerial } from "@/lib/serial-scanner";
import { useScannerSettings } from "@/store/scanner";

/** Starts the scan sources configured for this device (mounted once, inside the signed-in shell). */
export function ScannerHost() {
  const hidEnabled = useScannerSettings((s) => s.hidEnabled);
  const hidMaxInterval = useScannerSettings((s) => s.hidMaxInterval);
  const serialEnabled = useScannerSettings((s) => s.serialEnabled);
  const phoneEnabled = useScannerSettings((s) => s.phoneEnabled);

  useKeyboardScanner({ enabled: hidEnabled, maxInterval: hidMaxInterval });

  useEffect(() => {
    if (!serialEnabled) return;
    void reconnectSerial();
    return () => void disconnectSerial();
  }, [serialEnabled]);

  useEffect(() => {
    if (!phoneEnabled) return;
    resumePhone();
    return () => stopPhoneLoop();
  }, [phoneEnabled]);

  return null;
}
