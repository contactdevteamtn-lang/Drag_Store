import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import {
  Database,
  HardDriveDownload,
  Loader2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { Avatar } from "@/components/app/AppShell";
import { Field } from "@/features/products/ProductFormDialog";
import type { Role, User } from "@/lib/types";
import { ApiError, api } from "@/lib/api";
import { useFormat } from "@/hooks/useFormat";
import { qk, useActivity, useAdminStats, useSettings, useUsers } from "@/hooks/useStoreData";
import { useIsAdmin, useSession } from "@/store/session";
import { useCart } from "@/store/cart";
import { parseTND, toInputTND } from "@/utils/currency";
import { cn } from "@/lib/utils";
import { AppearancePanel } from "./AppearancePanel";
import { ScannerPanel } from "./ScannerPanel";
import { LoginImagePanel } from "./LoginImagePanel";

export function SettingsPage() {
  const { t } = useFormat();
  const isAdmin = useIsAdmin();
  return (
    <div className="space-y-6">
      <PageHeader title={t("settings.title")} />
      <AppearancePanel />
      <ScannerPanel />
      {isAdmin && (
        <>
          <StorePanel />
          <LoginImagePanel />
          <UsersPanel />
          <DataPanel />
          <ActivityPanel />
        </>
      )}
    </div>
  );
}

const storeSchema = z.object({
  name: z.string().trim().min(2),
  address: z.string().trim().min(2),
  city: z.string().trim().min(2),
  phone: z.string().trim().max(40),
  email: z.union([z.literal(""), z.email()]),
  taxId: z.string().trim().min(3),
  tradeRegister: z.string().trim(),
  timbre: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{0,3})?$/),
  applyTimbre: z.boolean(),
  invoicePrefix: z
    .string()
    .trim()
    .regex(/^[A-Z0-9]{2,6}$/i),
  ticketFooter: z.string().trim(),
  sellerMaxDiscountPct: z.coerce.number().int().min(0).max(100),
  creditAlertAmount: z
    .string()
    .trim()
    .regex(/^\d+([.,]\d{0,3})?$/),
  creditAlertDays: z.coerce.number().int().min(0).max(3650),
});
type StoreFormIn = z.input<typeof storeSchema>;
type StoreForm = z.output<typeof storeSchema>;

function StorePanel() {
  const { t } = useFormat();
  const settings = useSettings();
  const queryClient = useQueryClient();
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<
    StoreFormIn,
    unknown,
    StoreForm
  >({
    resolver: zodResolver(storeSchema),
  });

  useEffect(() => {
    if (!settings) return;
    reset({
      name: settings.name,
      address: settings.address,
      city: settings.city,
      phone: settings.phone,
      email: settings.email,
      taxId: settings.taxId,
      tradeRegister: settings.tradeRegister,
      timbre: toInputTND(settings.timbre),
      applyTimbre: settings.applyTimbre,
      invoicePrefix: settings.invoicePrefix,
      ticketFooter: settings.ticketFooter,
      sellerMaxDiscountPct: settings.sellerMaxDiscountPct,
      creditAlertAmount: toInputTND(settings.creditAlertAmount),
      creditAlertDays: settings.creditAlertDays,
    });
  }, [settings, reset]);

  const onSubmit = handleSubmit(async (v) => {
    try {
      const saved = await api.settings.update({
        ...v,
        invoicePrefix: v.invoicePrefix.toUpperCase(),
        timbre: parseTND(v.timbre),
        creditAlertAmount: parseTND(v.creditAlertAmount),
      });
      queryClient.setQueryData(qk.settings, saved);
      void queryClient.invalidateQueries({ queryKey: qk.alerts });
      void queryClient.invalidateQueries({ queryKey: qk.activity });
      toast.success(t("settings.saved"));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  });

  const errCls = (k: keyof StoreFormIn) => (formState.errors[k] ? "border-destructive" : "");
  return (
    <Panel title={t("settings.store")} subtitle={t("settings.storeSub")}>
      <form onSubmit={onSubmit} className="grid gap-4 md:grid-cols-3">
        <Field label={t("settings.storeName")}>
          <Input {...register("name")} className={errCls("name")} />
        </Field>
        <Field label={t("settings.address")}>
          <Input {...register("address")} className={errCls("address")} />
        </Field>
        <Field label={t("settings.city")}>
          <Input {...register("city")} className={errCls("city")} />
        </Field>
        <Field label={t("settings.phone")}>
          <Input {...register("phone")} />
        </Field>
        <Field label={t("settings.email")}>
          <Input {...register("email")} />
        </Field>
        <Field label={t("settings.taxId")}>
          <Input {...register("taxId")} className={cn("font-mono", errCls("taxId"))} />
        </Field>
        <Field label={t("settings.rc")}>
          <Input {...register("tradeRegister")} className="font-mono" />
        </Field>
        <Field label={t("settings.timbre")}>
          <Input
            {...register("timbre")}
            inputMode="decimal"
            className={cn("font-mono", errCls("timbre"))}
          />
        </Field>
        <Field label={t("settings.prefix")}>
          <Input
            {...register("invoicePrefix")}
            className={cn("font-mono uppercase", errCls("invoicePrefix"))}
          />
        </Field>
        <Field label={t("settings.footer")} className="md:col-span-2">
          <Input {...register("ticketFooter")} />
        </Field>
        <label className="flex items-center justify-between gap-3 self-end rounded-xl border p-2.5 text-sm">
          {t("settings.applyTimbre")}
          <Switch
            checked={watch("applyTimbre") ?? false}
            onCheckedChange={(c) => setValue("applyTimbre", c, { shouldDirty: true })}
          />
        </label>
        <div className="mt-2 border-t pt-4 md:col-span-3">
          <div className="text-sm font-semibold">{t("settings.rules")}</div>
          <p className="text-xs text-muted-foreground">{t("settings.rulesSub")}</p>
        </div>
        <Field label={t("settings.sellerMaxDiscount")}>
          <Input
            type="number"
            min={0}
            max={100}
            {...register("sellerMaxDiscountPct")}
            className={cn("font-mono", errCls("sellerMaxDiscountPct"))}
          />
        </Field>
        <Field label={t("settings.creditAlertAmount")}>
          <Input
            {...register("creditAlertAmount")}
            inputMode="decimal"
            className={cn("font-mono", errCls("creditAlertAmount"))}
          />
        </Field>
        <Field label={t("settings.creditAlertDays")}>
          <Input
            type="number"
            min={0}
            {...register("creditAlertDays")}
            className={cn("font-mono", errCls("creditAlertDays"))}
          />
        </Field>
        <div className="flex justify-end md:col-span-3">
          <Button type="submit" variant="brand" disabled={formState.isSubmitting}>
            {t("common.save")}
          </Button>
        </div>
      </form>
    </Panel>
  );
}

function UsersPanel() {
  const { t } = useFormat();
  const users = useUsers();
  const me = useSession((s) => s.user);
  const queryClient = useQueryClient();
  const [editing, setEditing] = useState<User | "new" | null>(null);
  const [deleting, setDeleting] = useState<User | null>(null);
  return (
    <Panel
      title={t("settings.users")}
      subtitle={t("settings.usersSub")}
      actions={
        <Button size="sm" variant="soft" onClick={() => setEditing("new")}>
          <Plus /> {t("settings.newUser")}
        </Button>
      }
    >
      <ul className="grid gap-3 md:grid-cols-3">
        {users.map((u) => (
          <li key={u.id} className="flex items-center gap-3 rounded-xl border p-3">
            <Avatar name={u.displayName} hue={u.hue} />
            <div className="min-w-0 flex-1">
              <div className="truncate font-medium">{u.displayName}</div>
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <span className="font-mono">{u.username}</span>
                <Badge variant={u.role === "admin" ? "soft" : "muted"}>
                  {t(`roles.${u.role}`)}
                </Badge>
              </div>
            </div>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setEditing(u)}
              aria-label={t("common.edit")}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hover:text-destructive"
              onClick={() =>
                u.id === me?.id ? toast.error(t("settings.cannotDeleteSelf")) : setDeleting(u)
              }
              aria-label={t("common.delete")}
            >
              <Trash2 />
            </Button>
          </li>
        ))}
      </ul>
      {editing && (
        <UserDialog user={editing === "new" ? null : editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDialog
        open={deleting != null}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("common.delete")}
        description={deleting?.displayName ?? ""}
        onConfirm={async () => {
          if (!deleting) return;
          try {
            await api.users.remove(deleting.id);
            void queryClient.invalidateQueries({ queryKey: qk.users });
            void queryClient.invalidateQueries({ queryKey: qk.profiles });
            toast.success(t("settings.userDeleted"));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : String(e));
          }
        }}
      />
    </Panel>
  );
}

function UserDialog({ user, onClose }: { user: User | null; onClose: () => void }) {
  const { t } = useFormat();
  const queryClient = useQueryClient();
  const [username, setUsername] = useState(user?.username ?? "");
  const [displayName, setDisplayName] = useState(user?.displayName ?? "");
  const [role, setRole] = useState<Role>(user?.role ?? "seller");
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  // Changing role requires a new secret (a seller's PIN is not a valid admin password and vice versa).
  const secretRequired = user == null || role !== user.role;
  const secretOk =
    secret === ""
      ? !secretRequired
      : role === "seller"
        ? /^\d{4}$/.test(secret)
        : secret.length >= 8;
  const valid =
    /^[a-z0-9._-]{3,32}$/.test(username.trim().toLowerCase()) &&
    displayName.trim().length >= 2 &&
    secretOk;

  const submit = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const data = {
        username: username.trim().toLowerCase(),
        displayName: displayName.trim(),
        role,
        secret: secret || undefined,
        hue: user?.hue ?? Math.floor(Math.random() * 360),
        active: user?.active ?? true,
      };
      if (user) await api.users.update(user.id, data);
      else await api.users.create(data);
      void queryClient.invalidateQueries({ queryKey: qk.users });
      void queryClient.invalidateQueries({ queryKey: qk.profiles });
      toast.success(t("settings.userSaved"));
      onClose();
    } catch (e) {
      toast.error(
        e instanceof ApiError && e.code === "DUPLICATE_USERNAME"
          ? `${t("settings.username")} ✕`
          : e instanceof Error
            ? e.message
            : String(e),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{user ? user.displayName : t("settings.newUser")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("settings.displayName")}>
            <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
          </Field>
          <Field label={t("settings.username")}>
            <Input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="font-mono"
            />
          </Field>
          <Field label={t("settings.role")}>
            <div className="flex gap-2">
              {(["seller", "admin"] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setRole(r);
                    setSecret("");
                  }}
                  className={cn(
                    "flex-1 rounded-xl border-2 p-2.5 text-sm font-semibold",
                    role === r ? "border-primary bg-primary-soft text-primary" : "border-border",
                  )}
                >
                  {t(`roles.${r}`)}
                </button>
              ))}
            </div>
          </Field>
          <Field label={role === "seller" ? t("settings.secretPin") : t("settings.secretPassword")}>
            <Input
              type="password"
              inputMode={role === "seller" ? "numeric" : "text"}
              maxLength={role === "seller" ? 4 : 128}
              autoComplete="new-password"
              value={secret}
              onChange={(e) =>
                setSecret(role === "seller" ? e.target.value.replace(/\D/g, "") : e.target.value)
              }
              placeholder={user && !secretRequired ? t("settings.secretKeep") : ""}
              className="font-mono"
            />
          </Field>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="brand" disabled={!valid || busy} onClick={() => void submit()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function DataPanel() {
  const { t } = useFormat();
  const clearSession = useSession((s) => s.clear);
  const queryClient = useQueryClient();
  const clearCart = useCart((s) => s.clear);
  const navigate = useNavigate();
  const [confirm, setConfirm] = useState<"reset" | "wipe" | null>(null);
  const [busy, setBusy] = useState(false);
  const counts = useAdminStats();
  const { dateTime } = useFormat();

  const backupNow = async () => {
    setBusy(true);
    try {
      const b = await api.admin.backupNow();
      void queryClient.invalidateQueries({ queryKey: qk.stats });
      toast.success(t("settings.backupDone", { file: b.file }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const run = async () => {
    setBusy(true);
    try {
      clearCart();
      if (confirm === "reset") {
        await api.admin.resetDemo(); // the server also ends every session
        toast.success(t("settings.resetDone"));
        clearSession();
        void navigate({ to: "/" });
      } else if (confirm === "wipe") {
        await api.admin.wipe();
        await queryClient.invalidateQueries();
        toast.success(t("settings.wipeDone"));
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel title={t("settings.data")} subtitle={t("settings.dataSub")}>
      <div className="mb-4 flex items-center gap-2 rounded-xl bg-muted px-4 py-3 text-sm">
        <Database className="size-4 text-primary" />
        <span className="font-mono tabular">
          {counts
            ? t("settings.storage", {
                products: counts.products,
                sales: counts.sales,
                movements: counts.movements,
                customers: counts.customers,
              })
            : "…"}
        </span>
        {busy && <Loader2 className="ms-auto size-4 animate-spin" />}
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        <div className="rounded-xl border p-4">
          <div className="font-semibold">{t("settings.backup")}</div>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.backupSub")}</p>
          <p className="mt-2 text-xs text-muted-foreground">
            {counts?.lastBackup
              ? t("settings.lastBackup", {
                  date: dateTime(counts.lastBackup.date),
                  size: Math.max(1, Math.round(counts.lastBackup.size / 1024)),
                })
              : t("settings.noBackup")}
          </p>
          <Button variant="soft" className="mt-3" disabled={busy} onClick={() => void backupNow()}>
            <HardDriveDownload /> {t("settings.backupNow")}
          </Button>
        </div>
        <div className="rounded-xl border p-4">
          <div className="font-semibold">{t("settings.reset")}</div>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.resetSub")}</p>
          <Button
            variant="soft"
            className="mt-3"
            disabled={busy || !counts?.demoResetAllowed}
            onClick={() => setConfirm("reset")}
          >
            <RotateCcw /> {t("settings.reset")}
          </Button>
          {counts && !counts.demoResetAllowed && (
            <p className="mt-2 text-xs text-muted-foreground">{t("settings.resetDisabled")}</p>
          )}
        </div>
        <div className="rounded-xl border border-destructive/30 p-4">
          <div className="font-semibold text-destructive">{t("settings.wipe")}</div>
          <p className="mt-1 text-sm text-muted-foreground">{t("settings.wipeSub")}</p>
          <Button
            variant="destructive-soft"
            className="mt-3"
            disabled={busy}
            onClick={() => setConfirm("wipe")}
          >
            <Trash2 /> {t("settings.wipe")}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirm != null}
        onOpenChange={(o) => !o && setConfirm(null)}
        title={confirm === "reset" ? t("settings.reset") : t("settings.wipe")}
        description={confirm === "reset" ? t("settings.resetConfirm") : t("settings.wipeConfirm")}
        destructive={confirm === "wipe"}
        onConfirm={run}
      />
    </Panel>
  );
}

function ActivityPanel() {
  const { t, dateTime } = useFormat();
  const logs = useActivity();
  return (
    <Panel title={t("settings.activity")}>
      <ul className="max-h-96 divide-y overflow-y-auto rounded-xl border text-sm scrollbar-thin">
        {logs.map((l) => (
          <li key={l.id} className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-4 py-2">
            <span className="w-36 shrink-0 font-mono text-xs text-muted-foreground tabular">
              {dateTime(l.date)}
            </span>
            <Badge variant="muted">{l.action}</Badge>
            <span className="font-medium">{l.userName}</span>
            <span className="text-muted-foreground">{l.details}</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
