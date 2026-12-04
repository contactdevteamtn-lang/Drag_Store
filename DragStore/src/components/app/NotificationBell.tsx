import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "@tanstack/react-router";
import { AlarmClock, Bell, BellRing, PackageMinus, PackageX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/hooks/useFormat";
import { useAlerts } from "@/hooks/useStoreData";
import type { StoreAlert } from "@/lib/types";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
const ICONS = { out_of_stock: PackageX, low_stock: PackageMinus, credit: AlarmClock };

/**
 * Top-bar notifications: products out of stock or below their minimum, and customers with a
 * high credit left unpaid for too long. A toast announces new critical alerts once per session.
 */
export function NotificationBell() {
  const { t, money, date } = useFormat();
  const alerts = useAlerts();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const announced = useRef<Set<string> | null>(null);

  const critical = alerts.filter((a) => a.severity === "critical");

  // Announce critical alerts: a summary on first load, then each new one.
  useEffect(() => {
    if (alerts.length === 0 && announced.current === null) return;
    const ids = new Set(critical.map((a) => a.id));
    if (announced.current === null) {
      announced.current = ids;
      if (critical.length > 0) {
        toast.warning(t("alerts.summary", { count: critical.length }), {
          description: summarize(critical, t),
          duration: 6000,
        });
      }
      return;
    }
    const fresh = critical.filter((a) => !announced.current!.has(a.id));
    for (const a of fresh.slice(0, 3)) toast.warning(line(a, t, money));
    announced.current = ids;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alerts]);

  // The panel is rendered in <body> (portal) with fixed coordinates taken from the bell, so no
  // page content (cards, charts, the blurred header's stacking context) can be drawn over it.
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number } | null>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const r = box.current?.getBoundingClientRect();
      if (!r) return;
      const rtl = document.documentElement.dir === "rtl";
      setPos(
        rtl
          ? { top: r.bottom + 8, left: Math.max(8, r.left) }
          : { top: r.bottom + 8, right: Math.max(8, window.innerWidth - r.right) },
      );
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent) {
        if (e.key === "Escape") setOpen(false);
        return;
      }
      const target = e.target as Node;
      if (!box.current?.contains(target) && !panel.current?.contains(target)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const groups: { kind: StoreAlert["kind"]; items: StoreAlert[] }[] = (
    ["credit", "out_of_stock", "low_stock"] as const
  )
    .map((kind) => ({ kind, items: alerts.filter((a) => a.kind === kind) }))
    .filter((g) => g.items.length > 0);

  const Icon = critical.length > 0 ? BellRing : Bell;

  return (
    <div ref={box} className="relative">
      <Button
        variant="ghost"
        size="icon"
        onClick={() => setOpen((o) => !o)}
        aria-label={t("alerts.title")}
        aria-expanded={open}
        className="relative"
      >
        <Icon className={cn(critical.length > 0 && "text-destructive")} />
        {alerts.length > 0 && (
          <span
            className={cn(
              "absolute -end-0.5 -top-0.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular",
              critical.length > 0
                ? "bg-destructive text-destructive-foreground"
                : "bg-warning text-warning-foreground",
            )}
          >
            {alerts.length > 99 ? "99+" : alerts.length}
          </span>
        )}
      </Button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            role="dialog"
            aria-label={t("alerts.title")}
            style={{ top: pos.top, left: pos.left, right: pos.right }}
            className="no-print fixed z-[100] w-[min(92vw,380px)] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-lift"
          >
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div className="font-semibold">{t("alerts.title")}</div>
              <span className="text-xs text-muted-foreground">
                {t("alerts.count", { count: alerts.length })}
              </span>
            </div>
            <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
              {groups.length === 0 && (
                <div className="px-4 py-10 text-center text-sm text-muted-foreground">
                  {t("alerts.none")}
                </div>
              )}
              {groups.map((g) => {
                const GIcon = ICONS[g.kind];
                return (
                  <div key={g.kind}>
                    <div className="flex items-center gap-2 bg-muted/60 px-4 py-1.5 text-xs font-semibold uppercase text-muted-foreground">
                      <GIcon className="size-3.5" /> {t(`alerts.kind.${g.kind}`)} ({g.items.length})
                    </div>
                    <ul className="divide-y">
                      {g.items.slice(0, 30).map((a) => (
                        <li key={a.id}>
                          <Link
                            to={a.kind === "credit" ? "/customers" : "/products"}
                            search={a.kind === "credit" ? { id: a.refId } : {}}
                            onClick={() => setOpen(false)}
                            className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-muted"
                          >
                            <span
                              className={cn(
                                "size-2 shrink-0 rounded-full",
                                a.severity === "critical" ? "bg-destructive" : "bg-warning",
                              )}
                            />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate font-medium">{a.title}</span>
                              <span className="block text-xs text-muted-foreground">
                                {a.kind === "credit"
                                  ? t("alerts.creditLine", {
                                      days: a.since ? Math.floor((Date.now() - a.since) / DAY) : 0,
                                      date: a.since ? date(a.since) : "—",
                                    })
                                  : a.kind === "out_of_stock"
                                    ? t("alerts.outLine")
                                    : t("alerts.lowLine", { stock: a.value, min: a.threshold })}
                              </span>
                            </span>
                            {a.kind === "credit" && (
                              <span className="font-mono text-sm font-semibold text-destructive tabular">
                                {money(a.value)}
                              </span>
                            )}
                          </Link>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

type T = ReturnType<typeof useFormat>["t"];

function summarize(alerts: StoreAlert[], t: T) {
  const out = alerts.filter((a) => a.kind === "out_of_stock").length;
  const credit = alerts.filter((a) => a.kind === "credit").length;
  return [
    out ? t("alerts.outCount", { count: out }) : "",
    credit ? t("alerts.creditCount", { count: credit }) : "",
  ]
    .filter(Boolean)
    .join(" · ");
}

function line(a: StoreAlert, t: T, money: (v: number) => string) {
  return a.kind === "credit"
    ? t("alerts.newCredit", { name: a.title, amount: money(a.value) })
    : t("alerts.newOut", { name: a.title });
}
