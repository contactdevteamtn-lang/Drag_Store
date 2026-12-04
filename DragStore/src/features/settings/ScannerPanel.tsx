import { useState, type ReactNode } from "react";
import {
  Bluetooth,
  Camera,
  CheckCircle2,
  Plug,
  ScanBarcode,
  Smartphone,
  Unplug,
  Usb,
  Volume2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { Panel } from "@/components/app/PageHeader";
import { useScanInput } from "@/hooks/useBarcodeScanner";
import { useFormat } from "@/hooks/useFormat";
import { beep } from "@/lib/scan-bus";
import { connectSerial, disconnectSerial, serialSupported } from "@/lib/serial-scanner";
import { useScannerRuntime, useScannerSettings, type ScanSource } from "@/store/scanner";
import { cn } from "@/lib/utils";

function Row({
  icon,
  title,
  help,
  checked,
  onChange,
  children,
}: {
  icon: ReactNode;
  title: string;
  help: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children?: ReactNode;
}) {
  return (
    <div className={cn("rounded-xl border p-4", checked && "border-primary/40 bg-primary-soft/30")}>
      <div className="flex items-start gap-3">
        <div className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-primary">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-semibold">{title}</div>
          <p className="mt-0.5 text-xs text-muted-foreground">{help}</p>
        </div>
        <Switch checked={checked} onCheckedChange={onChange} aria-label={title} />
      </div>
      {checked && children && <div className="mt-3 ps-12">{children}</div>}
    </div>
  );
}

/** Scanner set-up for THIS device: which sources are active, plus a live test area. */
export function ScannerPanel() {
  const { t, time } = useFormat();
  const s = useScannerSettings();
  const serial = useScannerRuntime((r) => r.serial);
  const serialLabel = useScannerRuntime((r) => r.serialLabel);
  const [test, setTest] = useState<{ code: string; source: ScanSource; at: number } | null>(null);

  // While this panel is open, scans land in the test area instead of the till.
  useScanInput((code, source) => {
    beep(true);
    setTest({ code, source, at: Date.now() });
  });

  return (
    <Panel title={t("scanner.title")} subtitle={t("scanner.subtitle")}>
      <div className="grid gap-3 lg:grid-cols-2">
        <Row
          icon={
            <span className="flex">
              <Usb className="size-4" />
              <Bluetooth className="-ms-1 size-4" />
            </span>
          }
          title={t("scanner.hid")}
          help={t("scanner.hidHelp")}
          checked={s.hidEnabled}
          onChange={(v) => s.update({ hidEnabled: v })}
        >
          <label className="block text-xs text-muted-foreground">
            {t("scanner.speed", { ms: s.hidMaxInterval })}
            <input
              type="range"
              min={20}
              max={150}
              step={5}
              value={s.hidMaxInterval}
              onChange={(e) => s.update({ hidMaxInterval: Number(e.target.value) })}
              className="mt-1 w-full accent-[var(--primary)]"
            />
          </label>
          <p className="mt-1 text-xs text-muted-foreground">{t("scanner.speedHelp")}</p>
        </Row>

        <Row
          icon={<Plug className="size-4" />}
          title={t("scanner.serial")}
          help={t("scanner.serialHelp")}
          checked={s.serialEnabled}
          onChange={(v) => {
            s.update({ serialEnabled: v });
            if (!v) void disconnectSerial();
          }}
        >
          {serialSupported() ? (
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={s.serialBaudRate}
                onChange={(e) => s.update({ serialBaudRate: Number(e.target.value) })}
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                aria-label="Baud"
              >
                {[9600, 19200, 38400, 57600, 115200].map((b) => (
                  <option key={b} value={b}>
                    {b} bauds
                  </option>
                ))}
              </select>
              {serial === "connected" ? (
                <Button size="sm" variant="outline" onClick={() => void disconnectSerial()}>
                  <Unplug /> {t("scanner.disconnect")}
                </Button>
              ) : (
                <Button size="sm" variant="soft" onClick={() => void connectSerial()}>
                  <Plug /> {t("scanner.connect")}
                </Button>
              )}
              <span
                className={cn(
                  "text-xs",
                  serial === "connected"
                    ? "text-success"
                    : serial === "error"
                      ? "text-destructive"
                      : "text-muted-foreground",
                )}
              >
                {t(`scanner.serialStatus.${serial}`)} {serialLabel && `· ${serialLabel}`}
              </span>
            </div>
          ) : (
            <p className="text-xs text-warning">{t("scanner.serialUnsupported")}</p>
          )}
        </Row>

        <Row
          icon={<Camera className="size-4" />}
          title={t("scanner.camera")}
          help={t("scanner.cameraHelp")}
          checked={s.cameraEnabled}
          onChange={(v) => s.update({ cameraEnabled: v })}
        >
          <div className="flex gap-2">
            {(["environment", "user"] as const).map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => s.update({ cameraFacing: f })}
                className={cn(
                  "rounded-lg border-2 px-3 py-1.5 text-xs font-semibold",
                  s.cameraFacing === f
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border",
                )}
              >
                {t(`scanner.facing.${f}`)}
              </button>
            ))}
          </div>
          {!window.isSecureContext && (
            <p className="mt-2 text-xs text-warning">{t("scanner.cameraInsecure")}</p>
          )}
        </Row>

        <Row
          icon={<Smartphone className="size-4" />}
          title={t("scanner.phone")}
          help={t("scanner.phoneSettingHelp")}
          checked={s.phoneEnabled}
          onChange={(v) => s.update({ phoneEnabled: v })}
        />

        <Row
          icon={<Volume2 className="size-4" />}
          title={t("scanner.beep")}
          help={t("scanner.beepHelp")}
          checked={s.beep}
          onChange={(v) => s.update({ beep: v })}
        />

        <div className="flex flex-col justify-center rounded-xl border-2 border-dashed p-4 text-center">
          <ScanBarcode className="mx-auto size-7 text-muted-foreground" />
          <div className="mt-2 text-sm font-semibold">{t("scanner.testTitle")}</div>
          {test ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-center gap-2 font-mono text-xl font-bold text-success">
                <CheckCircle2 className="size-5" /> {test.code}
              </div>
              <div className="text-xs text-muted-foreground">
                {t(`scanner.source.${test.source}`)} · {time(test.at)}
              </div>
            </div>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">{t("scanner.testHelp")}</p>
          )}
        </div>
      </div>
    </Panel>
  );
}
