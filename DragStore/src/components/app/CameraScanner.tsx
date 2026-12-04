import { useEffect, useId, useRef, useState } from "react";
import { CameraOff, ShieldAlert } from "lucide-react";
import { useFormat } from "@/hooks/useFormat";
import { useScannerSettings } from "@/store/scanner";

interface Props {
  /** Called for each decoded code. */
  onCode: (code: string) => void;
  /** Keep scanning after a code (phone scanner); otherwise the parent closes after the first. */
  continuous?: boolean;
  className?: string;
}

type Html5QrcodeLike = { stop: () => Promise<void>; clear: () => void; isScanning: boolean };

/** Same code read twice within this delay is ignored in continuous mode. */
const REPEAT_MS = 1800;

/** Live camera barcode reader (html5-qrcode, loaded on demand). */
export function CameraScanner({ onCode, continuous = false, className }: Props) {
  const { t } = useFormat();
  const facing = useScannerSettings((s) => s.cameraFacing);
  const rawId = useId();
  const elementId = `scanner-${rawId.replace(/[^a-zA-Z0-9]/g, "")}`;
  const [error, setError] = useState<"insecure" | "denied" | null>(null);
  const onCodeRef = useRef(onCode);
  onCodeRef.current = onCode;

  useEffect(() => {
    // Browsers only give camera access to HTTPS pages (or http://localhost).
    if (!window.isSecureContext || !navigator.mediaDevices) {
      setError("insecure");
      return;
    }
    setError(null);
    let stopped = false;
    let scanner: Html5QrcodeLike | null = null;
    let last = { code: "", at: 0 };

    const start = async () => {
      await new Promise((r) => setTimeout(r, 120)); // let the container mount (dialogs animate in)
      if (stopped) return;
      const { Html5Qrcode, Html5QrcodeSupportedFormats: F } = await import("html5-qrcode");
      if (stopped) return;
      const instance = new Html5Qrcode(elementId, {
        verbose: false,
        formatsToSupport: [
          F.EAN_13,
          F.EAN_8,
          F.UPC_A,
          F.UPC_E,
          F.CODE_128,
          F.CODE_39,
          F.ITF,
          F.QR_CODE,
        ],
      });
      scanner = instance;
      try {
        await instance.start(
          { facingMode: facing },
          { fps: 12, qrbox: { width: 260, height: 130 } },
          (decoded) => {
            if (stopped) return;
            const now = Date.now();
            if (decoded === last.code && now - last.at < REPEAT_MS) return;
            last = { code: decoded, at: now };
            if (!continuous) stopped = true;
            onCodeRef.current(decoded);
          },
          () => undefined,
        );
      } catch (e) {
        setError("denied");
        console.warn(e);
      }
    };
    void start();

    return () => {
      stopped = true;
      if (scanner?.isScanning) {
        void scanner
          .stop()
          .then(() => scanner?.clear())
          .catch(() => undefined);
      }
    };
  }, [elementId, facing, continuous]);

  return (
    <div className={`relative overflow-hidden rounded-xl bg-sidebar ${className ?? ""}`}>
      <div id={elementId} className="min-h-64 w-full" />
      {error && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 p-6 text-center text-sm text-sidebar-foreground">
          {error === "insecure" ? (
            <ShieldAlert className="size-8 text-accent" />
          ) : (
            <CameraOff className="size-8 text-accent" />
          )}
          <div className="font-semibold">
            {error === "insecure" ? t("scanner.cameraInsecure") : t("scanner.cameraDenied")}
          </div>
          {error === "insecure" && (
            <div className="text-xs text-sidebar-muted">{t("scanner.cameraInsecureHint")}</div>
          )}
        </div>
      )}
    </div>
  );
}
