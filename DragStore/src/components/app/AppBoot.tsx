import { useEffect, type ReactNode } from "react";
import { Store } from "lucide-react";
import { Toaster } from "sonner";
import i18n from "@/i18n";
import { applyAppearance, resolveTheme } from "@/lib/appearance";
import { useSession } from "@/store/session";
import { useUi } from "@/store/ui";
import { PrintHost } from "./PrintHost";

export function BootSplash({ message = "Connexion au serveur…" }: { message?: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-5 bg-background bg-tiles">
      <div className="flex size-16 animate-pulse items-center justify-center rounded-2xl bg-brand text-primary-foreground shadow-lift">
        <Store className="size-8" />
      </div>
      <div className="text-center">
        <div className="font-display text-xl font-bold text-foreground">DragStore Pro</div>
        <div className="mt-1 text-sm text-muted-foreground">{message}</div>
      </div>
    </div>
  );
}

export function AppBoot({ children }: { children: ReactNode }) {
  const theme = useUi((s) => s.theme);
  const palette = useUi((s) => s.palette);
  const brandHue = useUi((s) => s.brandHue);
  const accentHue = useUi((s) => s.accentHue);
  const radius = useUi((s) => s.radius);
  const lang = useUi((s) => s.lang);
  const status = useSession((s) => s.status);
  const bootstrap = useSession((s) => s.bootstrap);

  useEffect(() => {
    const apply = () => applyAppearance({ theme, palette, brandHue, accentHue, radius });
    apply();
    if (theme !== "system" || typeof window.matchMedia !== "function") return;
    // Follow the operating system when the theme is "system".
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme, palette, brandHue, accentHue, radius]);

  useEffect(() => {
    void i18n.changeLanguage(lang);
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
  }, [lang]);

  // The server owns the session (httpOnly cookie): ask it who we are before rendering routes.
  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  if (status === "unknown") return <BootSplash message={i18n.t("app.loading")} />;

  return (
    <>
      {children}
      <PrintHost />
      <Toaster
        position="top-center"
        richColors
        closeButton
        dir={lang === "ar" ? "rtl" : "ltr"}
        theme={resolveTheme(theme)}
      />
    </>
  );
}
