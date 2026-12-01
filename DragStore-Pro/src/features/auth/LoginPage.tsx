import { useEffect, useRef, useState } from "react";
import { Navigate } from "@tanstack/react-router";
import {
  AlertTriangle,
  ArrowLeft,
  Delete,
  KeyRound,
  Languages,
  Loader2,
  LogIn,
  RefreshCw,
  ShieldCheck,
  Store,
  WifiOff,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar } from "@/components/app/AppShell";
import { ApiError, type LoginTarget } from "@/lib/api";
import type { Profile } from "@/lib/types";
import { useBranding, useProfiles } from "@/hooks/useStoreData";
import { useFormat } from "@/hooks/useFormat";
import { useSession } from "@/store/session";
import { useUi } from "@/store/ui";
import { cn } from "@/lib/utils";
import { StoreIllustration } from "@/components/app/StoreIllustration";
import { DrogueriePack, PACKS } from "@/components/app/DrogueriePacks";

/** `stay`: render the form without redirecting after login (used by the phone scanner page). */
export function LoginPage({ stay = false }: { stay?: boolean } = {}) {
  const { t, lang } = useFormat();
  const setLang = useUi((s) => s.setLang);
  const session = useSession((s) => s.user);
  const [selected, setSelected] = useState<Profile | null>(null);

  if (session && !stay) return <Navigate to={session.role === "admin" ? "/dashboard" : "/pos"} />;

  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[1.15fr_1fr]">
      {/* Droguerie showcase in the theme colours (or over the admin's shop photo). */}
      <aside className="relative isolate overflow-hidden text-primary-foreground">
        <div className="absolute inset-0 -z-10">
          <LoginPicture />
        </div>
        <div className="flex h-full flex-col gap-5 px-5 pb-5 pt-5 sm:px-8 lg:gap-8 lg:p-10">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary-foreground/15 ring-1 ring-primary-foreground/25 backdrop-blur">
                <Store className="size-5" />
              </div>
              <div className="min-w-0">
                <div className="font-display text-xl font-bold leading-none">DragStore Pro</div>
                <div className="mt-1 truncate text-xs text-primary-foreground/75">{t("app.tagline")}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setLang(lang === "fr" ? "ar" : "fr")}
              className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full bg-primary-foreground/15 px-4 text-sm font-medium ring-1 ring-primary-foreground/25 backdrop-blur transition-colors hover:bg-primary-foreground/25 lg:hidden"
            >
              <Languages className="size-4" /> {lang === "fr" ? "العربية" : "Français"}
            </button>
          </div>

          <div className="hidden lg:mt-auto lg:block">
            <h2 className="max-w-lg font-display text-4xl font-extrabold leading-tight">{t("login.showcaseTitle")}</h2>
            <p className="mt-3 max-w-lg text-primary-foreground/80">{t("login.showcaseSub")}</p>
          </div>

          <ProductShowcase />

          <div className="hidden items-center gap-2 text-xs text-primary-foreground/80 lg:flex">
            <WifiOff className="size-3.5" /> {t("app.offline")}
          </div>
        </div>
      </aside>

      <main className="flex flex-col bg-tiles px-5 py-6 sm:px-12 sm:py-8">
        <div className="hidden justify-end lg:flex">
          <Button variant="outline" size="sm" onClick={() => setLang(lang === "fr" ? "ar" : "fr")}>
            <Languages /> {lang === "fr" ? "العربية" : "Français"}
          </Button>
        </div>
        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center lg:py-10">
          {!selected ? (
            <div className="animate-rise">
              <h1 className="text-3xl font-extrabold">{t("login.title")}</h1>
              <p className="mt-2 text-muted-foreground">{t("login.subtitle")}</p>
              <ProfilePicker onSelect={setSelected} />
              <CredentialsForm />
            </div>
          ) : selected.role === "admin" ? (
            <PasswordForm user={selected} onBack={() => setSelected(null)} />
          ) : (
            <PinPad user={selected} onBack={() => setSelected(null)} />
          )}
        </div>
      </main>
    </div>
  );
}

/** Shelf of droguerie products: a scrolling strip on phones, a 4×2 grid on large screens. */
function ProductShowcase() {
  const { t } = useFormat();
  return (
    <ul className="-mx-5 flex snap-x gap-3 overflow-x-auto px-5 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:-mx-8 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-4 lg:overflow-visible lg:px-0">
      {PACKS.map((kind, i) => (
        <li
          key={kind}
          className="w-28 shrink-0 snap-start rounded-2xl bg-card p-2 text-card-foreground shadow-lift ring-1 ring-black/5 sm:w-32 lg:w-auto lg:p-2.5"
        >
          <div
            className={cn(
              "flex aspect-square items-center justify-center rounded-xl",
              i % 2 ? "bg-accent-soft" : "bg-primary-soft",
            )}
          >
            <DrogueriePack kind={kind} className="size-[86%]" />
          </div>
          <div className="truncate px-1 pt-2 text-center text-xs font-semibold sm:text-sm">
            {t(`login.packs.${kind}`)}
          </div>
        </li>
      ))}
    </ul>
  );
}

/** Quick access: one tap on a profile, then password (admin) or PIN pad (seller). */
function ProfilePicker({ onSelect }: { onSelect: (p: Profile) => void }) {
  const { t } = useFormat();
  const profiles = useProfiles();

  if (profiles.isPending) {
    return (
      <div className="mt-8 flex items-center gap-2 rounded-2xl border bg-card p-4 text-sm text-muted-foreground shadow-card">
        <Loader2 className="size-4 animate-spin" /> {t("login.loadingProfiles")}
      </div>
    );
  }

  if (profiles.isError) {
    return (
      <div
        role="alert"
        className="mt-8 flex items-start gap-3 rounded-2xl border border-destructive/30 bg-destructive-soft p-4 text-sm text-destructive"
      >
        <AlertTriangle className="mt-0.5 size-4 shrink-0" />
        <div className="flex-1">{t("login.serverDown")}</div>
        <Button
          size="sm"
          variant="outline"
          onClick={() => void profiles.refetch()}
          disabled={profiles.isFetching}
        >
          <RefreshCw className={cn(profiles.isFetching && "animate-spin")} /> {t("login.retry")}
        </Button>
      </div>
    );
  }

  if (profiles.data.length === 0) return null;

  return (
    <div className="mt-6 grid grid-cols-3 gap-2 sm:gap-3">
      {profiles.data.map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() => onSelect(u)}
          className="group flex min-w-0 flex-col items-center gap-2 rounded-2xl border bg-muted/40 px-2 py-4 text-center transition-all hover:-translate-y-0.5 hover:border-primary/50 hover:bg-primary-soft hover:shadow-lift focus-visible:outline-2 focus-visible:outline-primary"
        >
          <Avatar name={u.displayName} hue={u.hue} size="lg" />
          <div className="line-clamp-2 w-full text-sm font-semibold leading-tight">{u.displayName}</div>
          <div className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {u.role === "admin" ? (
              <ShieldCheck className="size-3" />
            ) : (
              <KeyRound className="size-3" />
            )}
            {t(`roles.${u.role}`)}
          </div>
        </button>
      ))}
    </div>
  );
}

/** Classic form, always available: identifier + password (admin) or PIN (seller). */
function CredentialsForm() {
  const { t } = useFormat();
  const [username, setUsername] = useState("");
  const [secret, setSecret] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useLoginAction();

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = username.trim().toLowerCase();
    if (!name || !secret || busy) return;
    setBusy(true);
    const message = await attempt({ username: name }, secret);
    setBusy(false);
    if (message) {
      setError(message);
      setSecret("");
    }
  };

  return (
    <form onSubmit={submit} className="mt-8 space-y-4" noValidate>
      <div className="flex items-center gap-3 text-xs uppercase tracking-wide text-muted-foreground">
        <span className="h-px flex-1 bg-border" />
        {t("login.withCredentials")}
        <span className="h-px flex-1 bg-border" />
      </div>
      <div className="space-y-2">
        <label htmlFor="login-username" className="text-sm font-medium">
          {t("login.username")}
        </label>
        <Input
          id="login-username"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          maxLength={64}
          value={username}
          onChange={(e) => {
            setUsername(e.target.value);
            setError(null);
          }}
          className="h-11"
          required
        />
      </div>
      <div className="space-y-2">
        <label htmlFor="login-secret" className="text-sm font-medium">
          {t("login.secret")}
        </label>
        <Input
          id="login-secret"
          name="password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          value={secret}
          onChange={(e) => {
            setSecret(e.target.value);
            setError(null);
          }}
          className={cn("h-11", error && "border-destructive")}
          aria-invalid={error != null}
          aria-describedby={error ? "login-error" : undefined}
          required
        />
      </div>
      {error && (
        <p id="login-error" role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button
        type="submit"
        variant="brand"
        size="xl"
        className="w-full"
        disabled={busy || !username.trim() || !secret}
      >
        {busy ? <Loader2 className="animate-spin" /> : <LogIn />} {t("login.enter")}
      </Button>
    </form>
  );
}

function SelectedHeader({ user, onBack }: { user: Profile; onBack: () => void }) {
  const { t } = useFormat();
  return (
    <div className="text-center">
      <button
        type="button"
        onClick={onBack}
        className="mb-6 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4 rtl:rotate-180" /> {t("login.change")}
      </button>
      <div className="flex justify-center">
        <Avatar name={user.displayName} hue={user.hue} size="lg" />
      </div>
      <div className="mt-3 text-xl font-bold">{user.displayName}</div>
      <div className="text-sm text-muted-foreground">{t(`roles.${user.role}`)}</div>
    </div>
  );
}

/**
 * Calls the server and returns null on success (the session store then redirects),
 * or a message: wrong credentials vs. temporary lockout vs. server down.
 */
function useLoginAction() {
  const { t } = useFormat();
  const login = useSession((s) => s.login);
  return async (who: LoginTarget, secret: string): Promise<string | null> => {
    try {
      await login(who, secret);
      return null;
    } catch (e) {
      if (e instanceof ApiError && (e.code === "LOGIN_LOCKED" || e.code === "RATE_LIMITED")) {
        return e.message;
      }
      if (e instanceof ApiError && (e.status === 0 || e.status >= 500))
        return t("login.serverDown");
      return t("login.wrong");
    }
  };
}

function PasswordForm({ user, onBack }: { user: Profile; onBack: () => void }) {
  const { t } = useFormat();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useLoginAction();
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password || busy) return;
    setBusy(true);
    const message = await attempt({ userId: user.id }, password);
    setBusy(false);
    if (message) {
      setError(message);
      setPassword("");
    }
  };
  return (
    <form onSubmit={submit} className="animate-rise space-y-5">
      <SelectedHeader user={user} onBack={onBack} />
      <div className="space-y-2">
        <label htmlFor="pwd" className="text-sm font-medium">
          {t("login.password")}
        </label>
        <Input
          id="pwd"
          type="password"
          autoComplete="current-password"
          autoFocus
          maxLength={128}
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            setError(null);
          }}
          className={cn("h-12 text-base", error && "border-destructive")}
          aria-invalid={error != null}
        />
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </div>
      <Button
        type="submit"
        variant="brand"
        size="xl"
        className="w-full"
        disabled={busy || !password}
      >
        {busy && <Loader2 className="animate-spin" />} {t("login.enter")}
      </Button>
    </form>
  );
}

function PinPad({ user, onBack }: { user: Profile; onBack: () => void }) {
  const { t } = useFormat();
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const attempt = useLoginAction();
  const attemptRef = useRef(attempt);
  attemptRef.current = attempt;

  useEffect(() => {
    if (pin.length !== 4) return;
    setBusy(true);
    void attemptRef.current({ userId: user.id }, pin).then((message) => {
      setBusy(false);
      if (message) {
        setError(message);
        setPin("");
      }
    });
  }, [pin, user.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPin((p) => (p.length < 4 ? p + e.key : p));
      else if (e.key === "Backspace") setPin((p) => p.slice(0, -1));
      else return;
      setError(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const press = (d: string) => {
    if (busy) return;
    setError(null);
    setPin((p) => (p.length < 4 ? p + d : p));
  };

  return (
    <div className="animate-rise space-y-6">
      <SelectedHeader user={user} onBack={onBack} />
      <div className={cn("flex justify-center gap-3", error && "animate-pop")} dir="ltr">
        {[0, 1, 2, 3].map((i) => (
          <span
            key={i}
            className={cn(
              "size-4 rounded-full border-2 transition-colors",
              i < pin.length ? "border-primary bg-primary" : "border-input",
              error && "border-destructive",
            )}
          />
        ))}
      </div>
      <p
        role={error ? "alert" : undefined}
        className={cn(
          "min-h-5 text-center text-sm",
          error ? "text-destructive" : "text-muted-foreground",
        )}
      >
        {error ?? (busy ? "…" : t("login.pin"))}
      </p>
      <div className="mx-auto grid max-w-xs grid-cols-3 gap-3" dir="ltr">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <PinKey key={d} onClick={() => press(d)}>
            {d}
          </PinKey>
        ))}
        <span />
        <PinKey onClick={() => press("0")}>0</PinKey>
        <PinKey onClick={() => setPin((p) => p.slice(0, -1))} aria-label="Effacer">
          <Delete className="size-5" />
        </PinKey>
      </div>
    </div>
  );
}

function PinKey(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="flex h-16 items-center justify-center rounded-2xl border bg-card font-display text-2xl font-semibold shadow-card transition-all hover:border-primary/40 active:scale-95 active:bg-primary-soft"
    />
  );
}

/** The admin's own shop photo when set (Settings), otherwise the built-in illustration. */
function LoginPicture() {
  const image = useBranding().data?.loginImage;
  return image ? (
    <>
      <img src={image} alt="" className="absolute inset-0 size-full object-cover" />
      <div className="absolute inset-0 bg-gradient-to-br from-sidebar/80 via-sidebar/55 to-primary/70" />
    </>
  ) : (
    <StoreIllustration className="absolute inset-0 size-full" />
  );
}
