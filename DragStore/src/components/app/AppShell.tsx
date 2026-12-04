import { useEffect, useState, type ReactNode } from "react";
import { Link, useNavigate, useRouterState } from "@tanstack/react-router";
import {
  FileText,
  HandCoins,
  LayoutDashboard,
  Languages,
  LogOut,
  Moon,
  Package,
  Settings,
  ShoppingCart,
  Store,
  Sun,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { useFormat } from "@/hooks/useFormat";
import { useSettings } from "@/hooks/useStoreData";
import { useSession } from "@/store/session";
import { useUi } from "@/store/ui";
import { useCart } from "@/store/cart";
import { cn } from "@/lib/utils";
import { resolveTheme } from "@/lib/appearance";
import { NotificationBell } from "./NotificationBell";
import { ScannerHost } from "./ScannerHost";

type NavTo = "/dashboard" | "/pos" | "/products" | "/customers" | "/invoices" | "/settings";
interface NavItem {
  to: NavTo;
  label: string;
  /** Short label for the mobile bottom bar. */
  short: string;
  icon: LucideIcon;
  adminOnly?: boolean;
}

export function AppShell({ children }: { children: ReactNode }) {
  const { t, lang, dateTime } = useFormat();
  const user = useSession((s) => s.user);
  const logout = useSession((s) => s.logout);
  const clearCart = useCart((s) => s.clear);
  const { theme, toggleTheme, setLang } = useUi();
  const settings = useSettings();
  const navigate = useNavigate();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);

  const items: NavItem[] = [
    {
      to: "/dashboard",
      label: t("nav.dashboard"),
      short: t("nav.short.dashboard"),
      icon: LayoutDashboard,
      adminOnly: true,
    },
    { to: "/pos", label: t("nav.pos"), short: t("nav.pos"), icon: ShoppingCart },
    { to: "/products", label: t("nav.products"), short: t("nav.short.products"), icon: Package },
    {
      to: "/customers",
      label: t("nav.customers"),
      short: t("nav.short.customers"),
      icon: HandCoins,
    },
    { to: "/invoices", label: t("nav.invoices"), short: t("nav.short.invoices"), icon: FileText },
    { to: "/settings", label: t("nav.settings"), short: t("nav.short.settings"), icon: Settings },
  ];
  const visible = items.filter((i) => !i.adminOnly || user?.role === "admin");
  const isPos = pathname.startsWith("/pos");

  const doLogout = () => {
    clearCart();
    void logout().finally(() => navigate({ to: "/" }));
  };

  return (
    <div className="flex h-dvh overflow-hidden bg-background">
      <ScannerHost />
      {/* Sidebar */}
      <aside className="no-print hidden w-64 shrink-0 flex-col bg-sidebar text-sidebar-foreground lg:flex">
        <div className="flex items-center gap-3 px-5 py-5">
          <div className="flex size-10 items-center justify-center rounded-xl bg-sun text-accent-foreground shadow-glow">
            <Store className="size-5" />
          </div>
          <div className="min-w-0">
            <div className="font-display text-lg font-bold leading-tight">DragStore Pro</div>
            <div className="truncate text-xs text-sidebar-muted">{settings?.name}</div>
          </div>
        </div>
        <nav className="flex-1 space-y-1 px-3 py-2">
          {visible.map((item) => {
            const active = pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
                  active
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-muted hover:bg-sidebar-accent/60 hover:text-sidebar-foreground",
                )}
              >
                <item.icon className={cn("size-4.5", active && "text-sidebar-primary")} />
                {item.label}
                {active && <span className="ms-auto size-1.5 rounded-full bg-sidebar-primary" />}
              </Link>
            );
          })}
        </nav>
        <div className="mx-3 mb-3 rounded-xl border border-sidebar-border p-3">
          <div className="flex items-center gap-2 text-xs text-sidebar-muted">
            <WifiOff className="size-3.5 text-sidebar-primary" /> {t("app.offline")}
          </div>
        </div>
        {user && (
          <div className="flex items-center gap-3 border-t border-sidebar-border px-4 py-4">
            <Avatar name={user.displayName} hue={user.hue} />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{user.displayName}</div>
              <div className="text-xs text-sidebar-muted">{t(`roles.${user.role}`)}</div>
            </div>
            <button
              onClick={doLogout}
              className="rounded-lg p-2 text-sidebar-muted transition-colors hover:bg-sidebar-accent hover:text-sidebar-foreground"
              aria-label={t("nav.logout")}
            >
              <LogOut className="size-4 rtl:rotate-180" />
            </button>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="no-print flex h-14 shrink-0 items-center gap-3 border-b bg-card/80 px-4 backdrop-blur md:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <div className="flex size-8 items-center justify-center rounded-lg bg-brand text-primary-foreground">
              <Store className="size-4" />
            </div>
            <span className="font-display font-bold">DragStore</span>
          </div>
          <div className="hidden text-sm text-muted-foreground md:block tabular">
            {dateTime(now)}
          </div>
          <div className="ms-auto flex items-center gap-1">
            <NotificationBell />
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
              className="gap-1.5"
            >
              <Languages /> {lang === "fr" ? "العربية" : "Français"}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={toggleTheme}
              aria-label={t("common.theme")}
            >
              {resolveTheme(theme) === "dark" ? <Sun /> : <Moon />}
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={doLogout}
              aria-label={t("nav.logout")}
              className="lg:hidden"
            >
              <LogOut className="rtl:rotate-180" />
            </Button>
          </div>
        </header>

        <main
          className={cn(
            "min-h-0 flex-1 overflow-y-auto scrollbar-thin",
            isPos ? "" : "p-4 md:p-6 lg:p-8",
            // room for the fixed bottom navigation (and the till's checkout bar) on small screens
            isPos ? "pb-32 lg:pb-0" : "pb-20 lg:pb-0",
          )}
        >
          {isPos ? children : <div className="mx-auto max-w-7xl lg:pb-8">{children}</div>}
        </main>

        {/* Mobile bottom nav */}
        <nav className="no-print fixed inset-x-0 bottom-0 z-40 flex h-14 border-t bg-card lg:hidden">
          {visible.map((item) => {
            const active = pathname.startsWith(item.to);
            return (
              <Link
                key={item.to}
                to={item.to}
                className={cn(
                  "flex flex-1 flex-col items-center gap-0.5 py-2 text-[10px] font-medium",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <item.icon className="size-5" />
                <span className="w-full truncate px-0.5 text-center">{item.short}</span>
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

export function Avatar({
  name,
  hue,
  size = "md",
}: {
  name: string;
  hue: number;
  size?: "md" | "lg";
}) {
  const initials = name
    .replace(/—.*/, "")
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
  return (
    <div
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full font-display font-bold",
        size === "lg" ? "size-14 text-lg" : "size-9 text-sm",
      )}
      style={{ background: `oklch(0.85 0.09 ${hue})`, color: `oklch(0.3 0.1 ${hue})` }}
    >
      {initials}
    </div>
  );
}
