import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import qrcode from "qrcode-generator";
import { Camera, Keyboard, Loader2, ScanBarcode, Smartphone, Unplug, Usb } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useFormat } from "@/hooks/useFormat";
import { api } from "@/lib/api";
import { pairPhone, unpairPhone } from "@/lib/phone-relay";
import { BARCODE_RE, emitScan } from "@/lib/scan-bus";
import { useScannerRuntime, useScannerSettings } from "@/store/scanner";
import { cn } from "@/lib/utils";
import { CameraScanDialog } from "./CameraScanDialog";

/**
 * Buttons for the scan sources that need an action (camera, phone pairing, manual entry) and
 * small status chips for the always-on ones (keyboard-mode / serial scanners).
 */
export function ScanToolbar({
  allowManual = true,
  compact = false,
}: {
  allowManual?: boolean;
  compact?: boolean;
}) {
  const { t } = useFormat();
  const cameraEnabled = useScannerSettings((s) => s.cameraEnabled);
  const phoneEnabled = useScannerSettings((s) => s.phoneEnabled);
  const phoneCode = useScannerRuntime((s) => s.phoneCode);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [phoneOpen, setPhoneOpen] = useState(false);
  const [manualOpen, setManualOpen] = useState(false);
  const label = (s: string) => (
    <span className={cn(compact ? "sr-only" : "hidden sm:inline")}>{s}</span>
  );

  return (
    <>
      {cameraEnabled && (
        <Button type="button" variant="soft" className="h-11" onClick={() => setCameraOpen(true)}>
          <Camera /> {label(t("pos.camera"))}
        </Button>
      )}
      {phoneEnabled && (
        <Button
          type="button"
          variant={phoneCode ? "brand" : "soft"}
          className="h-11"
          onClick={() => setPhoneOpen(true)}
          aria-label={t("scanner.phone")}
        >
          <Smartphone /> {label(phoneCode ? t("scanner.phonePaired") : t("scanner.phone"))}
        </Button>
      )}
      {allowManual && (
        <Button
          type="button"
          variant="soft"
          className="h-11"
          onClick={() => setManualOpen(true)}
          aria-label={t("scanner.manual")}
        >
          <Keyboard /> {label(t("scanner.manual"))}
        </Button>
      )}
      <CameraScanDialog open={cameraOpen} onOpenChange={setCameraOpen} />
      <PhonePairDialog open={phoneOpen} onOpenChange={setPhoneOpen} />
      {allowManual && <ManualCodeDialog open={manualOpen} onOpenChange={setManualOpen} />}
    </>
  );
}

/** "Scanner ready" chips for the till header. */
export function ScanStatus() {
  const { t } = useFormat();
  const hid = useScannerSettings((s) => s.hidEnabled);
  const serialEnabled = useScannerSettings((s) => s.serialEnabled);
  const serial = useScannerRuntime((s) => s.serial);
  const phoneCode = useScannerRuntime((s) => s.phoneCode);
  return (
    <span className="ms-auto hidden shrink-0 items-center gap-3 text-xs text-muted-foreground xl:flex">
      {hid && (
        <span className="flex items-center gap-1.5">
          <ScanBarcode className="size-4 text-success" /> {t("pos.scannerReady")}
        </span>
      )}
      {serialEnabled && (
        <span className="flex items-center gap-1.5">
          {serial === "connected" ? (
            <Usb className="size-4 text-success" />
          ) : (
            <Unplug className="size-4 text-warning" />
          )}
          {t(`scanner.serialStatus.${serial}`)}
        </span>
      )}
      {phoneCode && (
        <span className="flex items-center gap-1.5">
          <Smartphone className="size-4 text-success" /> {t("scanner.phonePaired")}
        </span>
      )}
    </span>
  );
}

function PhonePairDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, time } = useFormat();
  const code = useScannerRuntime((s) => s.phoneCode);
  const status = useScannerRuntime((s) => s.phoneStatus);
  const lastAt = useScannerRuntime((s) => s.phoneLastAt);
  const [busy, setBusy] = useState(false);
  const info = useQuery({
    queryKey: ["server-info"],
    queryFn: () => api.serverInfo(),
    enabled: open,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (!open || code || busy) return;
    setBusy(true);
    pairPhone()
      .catch((e: unknown) => toast.error(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
    // Only when the dialog opens without a pairing.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Phones need the PC's network address, not "localhost".
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
  const host = local && info.data?.addresses[0] ? info.data.addresses[0] : window.location.hostname;
  const port = window.location.port ? `:${window.location.port}` : "";
  const url = `${window.location.protocol}//${host}${port}/scanner${code ? `?code=${code}` : ""}`;
  const qr = useMemo(() => {
    const q = qrcode(0, "M");
    q.addData(url);
    q.make();
    return q.createDataURL(4, 2);
  }, [url]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Smartphone className="size-5 text-primary" /> {t("scanner.phoneTitle")}
          </DialogTitle>
          <DialogDescription>{t("scanner.phoneHelp")}</DialogDescription>
        </DialogHeader>
        {!code ? (
          <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
            <Loader2 className="size-5 animate-spin" /> {t("app.loading")}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-[auto_1fr] sm:items-center">
            <img src={qr} alt="QR" className="mx-auto size-40 rounded-lg bg-white p-1" />
            <div className="space-y-3 text-center sm:text-start">
              <div>
                <div className="text-xs text-muted-foreground">{t("scanner.pairingCode")}</div>
                <div className="font-mono text-4xl font-bold tracking-[0.25em] tabular">{code}</div>
              </div>
              <div className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-xs">{url}</div>
              <div
                className={cn(
                  "flex items-center gap-2 text-xs",
                  status === "error" ? "text-destructive" : "text-success",
                )}
              >
                <span
                  className={cn(
                    "size-2 rounded-full",
                    status === "error" ? "bg-destructive" : "animate-pulse bg-success",
                  )}
                />
                {status === "error"
                  ? t("scanner.phoneError")
                  : lastAt
                    ? t("scanner.phoneLast", { time: time(lastAt) })
                    : t("scanner.phoneWaiting")}
              </div>
            </div>
          </div>
        )}
        {local && !info.data?.addresses.length && (
          <p className="text-xs text-warning">{t("scanner.localhostHint")}</p>
        )}
        {window.location.protocol === "http:" && (
          <p className="text-xs text-muted-foreground">{t("scanner.httpHint")}</p>
        )}
        <DialogFooter>
          {code && (
            <Button
              variant="outline"
              onClick={() => {
                void unpairPhone();
                onOpenChange(false);
              }}
            >
              <Unplug /> {t("scanner.unpair")}
            </Button>
          )}
          <Button variant="brand" onClick={() => onOpenChange(false)}>
            {t("common.close")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function ManualCodeDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const { t } = useFormat();
  const [value, setValue] = useState("");
  const valid = BARCODE_RE.test(value.trim());
  useEffect(() => {
    if (open) setValue("");
  }, [open]);
  const submit = () => {
    if (!valid) return;
    onOpenChange(false);
    emitScan(value, "manual");
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Keyboard className="size-5 text-primary" /> {t("scanner.manualTitle")}
          </DialogTitle>
          <DialogDescription>{t("scanner.manualHelp")}</DialogDescription>
        </DialogHeader>
        <Input
          autoFocus
          inputMode="numeric"
          value={value}
          onChange={(e) => setValue(e.target.value.replace(/[^0-9A-Za-z]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && submit()}
          placeholder="6191234567890"
          className="h-14 text-center font-mono text-2xl tracking-widest"
        />
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="brand" disabled={!valid} onClick={submit}>
            {t("common.add")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
