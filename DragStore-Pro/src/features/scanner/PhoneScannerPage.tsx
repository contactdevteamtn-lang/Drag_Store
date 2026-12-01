import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  CheckCircle2,
  Keyboard,
  Link2,
  Loader2,
  LogOut,
  ScanBarcode,
  Send,
  Store,
  Unplug,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CameraScanner } from "@/components/app/CameraScanner";
import { useKeyboardScanner, useScanInput } from "@/hooks/useBarcodeScanner";
import { useFormat } from "@/hooks/useFormat";
import { ApiError, api } from "@/lib/api";
import { BARCODE_RE, beep } from "@/lib/scan-bus";
import { useSession } from "@/store/session";
import { useScannerSettings } from "@/store/scanner";
import { cn } from "@/lib/utils";

interface Sent {
  code: string;
  at: number;
  ok: boolean;
}

const PAIR_KEY = "dragstore-phone-pairing";

/**
 * Phone used as a wireless barcode scanner for a till: pair with the 6-digit code shown on the
 * till, then every code read by the camera (or typed, or from a Bluetooth scanner paired with
 * the phone) is sent to that till's basket or product form.
 */
export function PhoneScannerPage({ initialCode }: { initialCode?: string | undefined }) {
  const { t, time } = useFormat();
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const hidMaxInterval = useScannerSettings((s) => s.hidMaxInterval);
  const [code, setCode] = useState<string | null>(null);
  const [input, setInput] = useState(initialCode ?? sessionStorage.getItem(PAIR_KEY) ?? "");
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [manual, setManual] = useState("");
  const [sent, setSent] = useState<Sent[]>([]);
  const [camera, setCamera] = useState(true);

  const pair = async (value: string) => {
    if (!/^\d{6}$/.test(value)) return;
    setChecking(true);
    setError(null);
    try {
      await api.scanRelay.check(value);
      sessionStorage.setItem(PAIR_KEY, value);
      setCode(value);
    } catch (e) {
      setError(
        e instanceof ApiError && e.status === 404 ? t("scanner.badCode") : t("login.serverDown"),
      );
    } finally {
      setChecking(false);
    }
  };

  // Auto-pair when the QR code carried ?code=123456 (or after a reload).
  useEffect(() => {
    if (/^\d{6}$/.test(input)) void pair(input);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const send = async (raw: string) => {
    const barcode = raw.trim();
    if (!code || !BARCODE_RE.test(barcode)) return;
    try {
      await api.scanRelay.send(code, barcode);
      beep(true);
      if ("vibrate" in navigator) navigator.vibrate?.(60);
      setSent((s) => [{ code: barcode, at: Date.now(), ok: true }, ...s].slice(0, 20));
    } catch (e) {
      beep(false);
      setSent((s) => [{ code: barcode, at: Date.now(), ok: false }, ...s].slice(0, 20));
      if (e instanceof ApiError && e.status === 404) {
        sessionStorage.removeItem(PAIR_KEY);
        setCode(null);
        setError(t("scanner.pairingLost"));
      }
    }
  };

  // A Bluetooth scanner paired with the phone in keyboard mode also works on this page.
  useKeyboardScanner({ enabled: code != null, maxInterval: hidMaxInterval });
  useScanInput((c) => void send(c), { enabled: code != null });

  return (
    <div className="flex min-h-dvh flex-col bg-background bg-tiles">
      <header className="flex items-center gap-3 border-b bg-card/90 px-4 py-3 backdrop-blur">
        <div className="flex size-9 items-center justify-center rounded-xl bg-brand text-primary-foreground">
          <ScanBarcode className="size-5" />
        </div>
        <div className="min-w-0 flex-1">
          <div className="font-display font-bold leading-tight">{t("scanner.phonePageTitle")}</div>
          <div className="truncate text-xs text-muted-foreground">{user?.displayName}</div>
        </div>
        <Button variant="ghost" size="icon" asChild aria-label={t("scanner.openTill")}>
          <Link to="/">
            <Store />
          </Link>
        </Button>
        <Button
          variant="ghost"
          size="icon"
          onClick={() => void logout()}
          aria-label={t("nav.logout")}
        >
          <LogOut />
        </Button>
      </header>

      <main className="mx-auto w-full max-w-md flex-1 space-y-4 p-4">
        {!code ? (
          <div className="space-y-4 rounded-2xl border bg-card p-5 shadow-card">
            <h1 className="text-xl font-bold">{t("scanner.enterCode")}</h1>
            <p className="text-sm text-muted-foreground">{t("scanner.enterCodeHelp")}</p>
            <Input
              autoFocus
              inputMode="numeric"
              maxLength={6}
              value={input}
              onChange={(e) => setInput(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={(e) => e.key === "Enter" && void pair(input)}
              placeholder="000000"
              className="h-16 text-center font-mono text-3xl tracking-[0.4em]"
            />
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button
              variant="brand"
              size="xl"
              className="w-full"
              disabled={input.length !== 6 || checking}
              onClick={() => void pair(input)}
            >
              {checking ? <Loader2 className="animate-spin" /> : <Link2 />} {t("scanner.pair")}
            </Button>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between rounded-2xl bg-success-soft px-4 py-3 text-success">
              <span className="flex items-center gap-2 text-sm font-semibold">
                <CheckCircle2 className="size-4" /> {t("scanner.pairedWith", { code })}
              </span>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  sessionStorage.removeItem(PAIR_KEY);
                  setCode(null);
                }}
              >
                <Unplug /> {t("scanner.unpair")}
              </Button>
            </div>

            {camera ? (
              <CameraScanner continuous onCode={(c) => void send(c)} />
            ) : (
              <div className="rounded-xl border bg-card p-4 text-center text-sm text-muted-foreground">
                {t("scanner.cameraOff")}
              </div>
            )}
            <Button variant="outline" className="w-full" onClick={() => setCamera((v) => !v)}>
              {camera ? t("scanner.stopCamera") : t("scanner.startCamera")}
            </Button>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Keyboard className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  inputMode="numeric"
                  value={manual}
                  onChange={(e) => setManual(e.target.value.replace(/[^0-9A-Za-z]/g, ""))}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      void send(manual);
                      setManual("");
                    }
                  }}
                  placeholder={t("scanner.manualPlaceholder")}
                  className="h-11 ps-9 font-mono"
                />
              </div>
              <Button
                className="h-11"
                variant="brand"
                disabled={!BARCODE_RE.test(manual)}
                onClick={() => {
                  void send(manual);
                  setManual("");
                }}
              >
                <Send />
              </Button>
            </div>

            <ul className="divide-y rounded-2xl border bg-card text-sm">
              {sent.length === 0 && (
                <li className="px-4 py-6 text-center text-muted-foreground">
                  {t("scanner.nothingSent")}
                </li>
              )}
              {sent.map((s, i) => (
                <li key={`${s.at}-${i}`} className="flex items-center gap-3 px-4 py-2">
                  {s.ok ? (
                    <CheckCircle2 className="size-4 text-success" />
                  ) : (
                    <XCircle className="size-4 text-destructive" />
                  )}
                  <span className={cn("flex-1 font-mono", !s.ok && "text-destructive")}>
                    {s.code}
                  </span>
                  <span className="text-xs text-muted-foreground tabular">{time(s.at)}</span>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
