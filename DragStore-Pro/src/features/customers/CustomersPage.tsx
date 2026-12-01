import { useEffect, useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  AlarmClock,
  Banknote,
  CreditCard,
  HandCoins,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { KpiCard } from "@/components/app/KpiCard";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { Field } from "@/features/products/ProductFormDialog";
import { InvoiceDetailDialog } from "@/features/invoices/InvoiceDetailDialog";
import { ApiError, api } from "@/lib/api";
import type { Customer, Sale } from "@/lib/types";
import { useFormat } from "@/hooks/useFormat";
import { qk, useCustomerDetail, useCustomers, useSettings } from "@/hooks/useStoreData";
import { useIsAdmin } from "@/store/session";
import { parseTND, toInputTND } from "@/utils/currency";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
type Filter = "all" | "debt" | "late";

export function CustomersPage() {
  const { t, money, num } = useFormat();
  const customers = useCustomers();
  const settings = useSettings();
  const isAdmin = useIsAdmin();
  const search = useSearch({ strict: false }) as { id?: number };
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [editing, setEditing] = useState<Customer | "new" | null>(null);
  const [detailId, setDetailId] = useState<number | null>(null);

  // Deep link from a notification: /customers?id=12
  useEffect(() => {
    if (search.id) {
      setDetailId(Number(search.id));
      void navigate({ to: "/customers", search: {}, replace: true });
    }
  }, [search.id, navigate]);

  const now = Date.now();
  const isLate = (c: Customer) =>
    settings != null &&
    c.balance > 0 &&
    c.balance >= settings.creditAlertAmount &&
    c.unpaidSince != null &&
    now - c.unpaidSince >= settings.creditAlertDays * DAY;

  const totalDue = customers.reduce((s, c) => s + Math.max(0, c.balance), 0);
  const debtors = customers.filter((c) => c.balance > 0);
  const late = customers.filter(isLate);

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => filter === "all" || (filter === "debt" ? c.balance > 0 : isLate(c)))
      .filter((c) => !q || c.name.toLowerCase().includes(q) || c.phone.includes(q))
      .sort((a, b) => b.balance - a.balance || a.name.localeCompare(b.name));
    // isLate depends on settings, captured through `late`
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [customers, query, filter, settings]);

  const daysSince = (ts: number | null) => (ts ? Math.floor((now - ts) / DAY) : null);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("customers.title")}
        subtitle={t("customers.subtitle", { count: customers.length })}
        actions={
          <Button variant="brand" onClick={() => setEditing("new")}>
            <Plus /> {t("customers.new")}
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard
          icon={Wallet}
          tone="warning"
          label={t("customers.totalDue")}
          value={money(totalDue)}
        />
        <KpiCard
          icon={Users}
          label={t("customers.debtors")}
          value={num(debtors.length)}
          onClick={() => setFilter("debt")}
        />
        <KpiCard
          icon={AlarmClock}
          tone="danger"
          label={t("customers.late")}
          value={num(late.length)}
          hint={
            settings
              ? t("customers.lateRule", {
                  amount: money(settings.creditAlertAmount),
                  days: settings.creditAlertDays,
                })
              : undefined
          }
          onClick={() => setFilter("late")}
        />
      </div>

      <Panel>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <div className="relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("customers.search")}
              className="ps-9"
            />
          </div>
          {(["all", "debt", "late"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-full border px-3.5 py-1.5 text-sm font-medium",
                filter === f
                  ? "border-primary bg-primary text-primary-foreground"
                  : "hover:bg-muted",
              )}
            >
              {t(`customers.filter.${f}`)}
            </button>
          ))}
        </div>
        {/* Phones: one card per customer */}
        <ul className="space-y-2 md:hidden">
          {rows.map((c) => {
            const days = daysSince(c.unpaidSince);
            const lateRow = isLate(c);
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => setDetailId(c.id)}
                  className={cn(
                    "w-full rounded-xl border p-3 text-start transition-colors hover:bg-muted/40",
                    !c.active && "opacity-60",
                    lateRow && "border-destructive/40",
                  )}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{c.name}</div>
                      <div className="font-mono text-xs text-muted-foreground">
                        {c.phone || "—"}
                      </div>
                    </div>
                    <div
                      className={cn(
                        "shrink-0 font-mono font-semibold tabular",
                        c.balance > 0
                          ? lateRow
                            ? "text-destructive"
                            : "text-warning"
                          : "text-muted-foreground",
                      )}
                    >
                      {money(c.balance)}
                    </div>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {days != null && (
                      <Badge variant={lateRow ? "danger" : days >= 15 ? "warning" : "muted"}>
                        {t("customers.unpaidSince")} {t("customers.days", { count: days })}
                      </Badge>
                    )}
                    <span>
                      {t("customers.limit")} :{" "}
                      {c.creditLimit > 0 ? money(c.creditLimit) : t("customers.noLimit")}
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
          {rows.length === 0 && (
            <li className="py-10 text-center text-sm text-muted-foreground">
              {t("common.noData")}
            </li>
          )}
        </ul>
        <div className="hidden overflow-x-auto rounded-xl border md:block">
          <table className="w-full text-sm">
            <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-start">{t("customers.name")}</th>
                <th className="px-3 py-2 text-start">{t("customers.phone")}</th>
                <th className="px-3 py-2 text-end">{t("customers.balance")}</th>
                <th className="px-3 py-2 text-start">{t("customers.unpaidSince")}</th>
                <th className="px-3 py-2 text-end">{t("customers.limit")}</th>
                <th className="px-3 py-2 text-end">{t("common.actions")}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => {
                const days = daysSince(c.unpaidSince);
                const lateRow = isLate(c);
                return (
                  <tr
                    key={c.id}
                    className={cn(
                      "cursor-pointer border-t hover:bg-muted/40",
                      !c.active && "opacity-60",
                    )}
                    onClick={() => setDetailId(c.id)}
                  >
                    <td className="px-3 py-2.5">
                      <div className="font-medium">{c.name}</div>
                      {c.note && <div className="text-xs text-muted-foreground">{c.note}</div>}
                    </td>
                    <td className="px-3 py-2.5 font-mono text-xs">{c.phone || "—"}</td>
                    <td
                      className={cn(
                        "px-3 py-2.5 text-end font-mono font-semibold tabular",
                        c.balance > 0
                          ? lateRow
                            ? "text-destructive"
                            : "text-warning"
                          : "text-muted-foreground",
                      )}
                    >
                      {money(c.balance)}
                    </td>
                    <td className="px-3 py-2.5">
                      {days == null ? (
                        <span className="text-muted-foreground">—</span>
                      ) : (
                        <Badge variant={lateRow ? "danger" : days >= 15 ? "warning" : "muted"}>
                          {t("customers.days", { count: days })}
                        </Badge>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-end font-mono text-xs tabular">
                      {c.creditLimit > 0 ? money(c.creditLimit) : t("customers.noLimit")}
                    </td>
                    <td className="px-3 py-2.5 text-end" onClick={(e) => e.stopPropagation()}>
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="soft"
                          disabled={c.balance <= 0}
                          onClick={() => setDetailId(c.id)}
                        >
                          <HandCoins /> {t("customers.pay")}
                        </Button>
                        {isAdmin && (
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => setEditing(c)}
                            aria-label={t("common.edit")}
                          >
                            <Pencil />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-3 py-10 text-center text-muted-foreground">
                    {t("common.noData")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      {editing && (
        <CustomerDialog
          customer={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
        />
      )}
      {detailId != null && <CustomerDetailDialog id={detailId} onClose={() => setDetailId(null)} />}
    </div>
  );
}

function CustomerDialog({ customer, onClose }: { customer: Customer | null; onClose: () => void }) {
  const { t } = useFormat();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [note, setNote] = useState(customer?.note ?? "");
  const [limit, setLimit] = useState(
    customer && customer.creditLimit > 0 ? toInputTND(customer.creditLimit) : "",
  );
  const [active, setActive] = useState(customer?.active ?? true);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const limitOk = limit === "" || /^\d+([.,]\d{0,3})?$/.test(limit);
  const valid = name.trim().length >= 2 && limitOk;

  const save = async () => {
    if (!valid) return;
    setBusy(true);
    try {
      const data = {
        name: name.trim(),
        phone: phone.trim(),
        note: note.trim(),
        creditLimit: limit === "" ? 0 : parseTND(limit),
        active,
      };
      if (customer) await api.customers.update(customer.id, data);
      else await api.customers.create(data);
      void queryClient.invalidateQueries({ queryKey: qk.customers });
      void queryClient.invalidateQueries({ queryKey: qk.alerts });
      toast.success(t("customers.saved"));
      onClose();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{customer ? customer.name : t("customers.new")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-4">
          <Field label={t("customers.name")}>
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} />
          </Field>
          <Field label={t("customers.phone")}>
            <Input
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value.replace(/[^0-9+ ().-]/g, ""))}
              className="font-mono"
            />
          </Field>
          <Field label={t("customers.note")}>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {isAdmin && (
            <>
              <Field label={`${t("customers.limit")} (DT) — ${t("customers.limitHint")}`}>
                <Input
                  inputMode="decimal"
                  placeholder={t("customers.noLimit")}
                  value={limit}
                  onChange={(e) => setLimit(e.target.value.replace(/[^\d.,]/g, ""))}
                  className={cn("font-mono", !limitOk && "border-destructive")}
                />
              </Field>
              {customer && (
                <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
                  {t("customers.active")}
                  <Switch checked={active} onCheckedChange={setActive} />
                </label>
              )}
            </>
          )}
        </div>
        <DialogFooter className="gap-2">
          {customer && isAdmin && (
            <Button
              variant="destructive-soft"
              className="me-auto"
              onClick={() => setDeleting(true)}
            >
              <Trash2 /> {t("common.delete")}
            </Button>
          )}
          <Button variant="outline" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button variant="brand" disabled={!valid || busy} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
        <ConfirmDialog
          open={deleting}
          onOpenChange={setDeleting}
          title={t("common.delete")}
          description={customer?.name ?? ""}
          destructive
          onConfirm={async () => {
            if (!customer) return;
            try {
              await api.customers.remove(customer.id);
              void queryClient.invalidateQueries({ queryKey: qk.customers });
              toast.success(t("customers.deleted"));
              onClose();
            } catch (e) {
              toast.error(
                e instanceof ApiError && e.code === "CUSTOMER_HAS_HISTORY"
                  ? t("customers.hasHistory")
                  : e instanceof Error
                    ? e.message
                    : String(e),
              );
            }
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function CustomerDetailDialog({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, money, dateTime, date } = useFormat();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const detail = useCustomerDetail(id);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState<"cash" | "card">("cash");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [openSale, setOpenSale] = useState<Sale | null>(null);

  const c = detail.data?.customer;
  const amountM = amount === "" ? 0 : parseTND(amount);
  const valid = c != null && amountM > 0 && amountM <= c.balance;

  const refresh = () => {
    void queryClient.invalidateQueries({ queryKey: qk.customers });
    void queryClient.invalidateQueries({ queryKey: qk.alerts });
    void queryClient.invalidateQueries({ queryKey: qk.activity });
  };

  const pay = async () => {
    if (!valid || !c) return;
    setBusy(true);
    try {
      const res = await api.customers.pay(c.id, { amount: amountM, method, note: note.trim() });
      queryClient.setQueryData(qk.customer(c.id), res);
      refresh();
      setAmount("");
      setNote("");
      toast.success(t("customers.paid", { amount: money(amountM) }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const showSale = async (saleId: number) => {
    try {
      setOpenSale(await api.sales.get(saleId));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <>
      <Dialog open={openSale == null} onOpenChange={(o) => !o && onClose()}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{c?.name ?? "…"}</DialogTitle>
            <DialogDescription className="flex flex-wrap items-center gap-3">
              {c?.phone && (
                <span className="flex items-center gap-1 font-mono">
                  <Phone className="size-3.5" /> {c.phone}
                </span>
              )}
              {c?.note}
            </DialogDescription>
          </DialogHeader>
          {c && (
            <div className="grid gap-4 md:grid-cols-[1fr_280px]">
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-warning-soft p-3">
                    <div className="text-xs text-muted-foreground">{t("customers.balance")}</div>
                    <div className="font-mono text-2xl font-bold tabular">{money(c.balance)}</div>
                  </div>
                  <div className="rounded-xl bg-muted p-3">
                    <div className="text-xs text-muted-foreground">
                      {t("customers.unpaidSince")}
                    </div>
                    <div className="font-mono text-lg font-semibold tabular">
                      {c.unpaidSince ? date(c.unpaidSince) : "—"}
                    </div>
                  </div>
                </div>
                <div>
                  <div className="mb-2 text-sm font-semibold">{t("customers.history")}</div>
                  <ul className="max-h-72 divide-y overflow-y-auto rounded-xl border text-sm scrollbar-thin">
                    {mergeHistory(detail.data!).map((h) =>
                      h.kind === "sale" ? (
                        <li key={`s${h.id}`}>
                          <button
                            className="flex w-full items-center gap-3 px-3 py-2 text-start hover:bg-muted"
                            onClick={() => void showSale(h.id)}
                          >
                            <span className="w-32 shrink-0 font-mono text-xs text-muted-foreground tabular">
                              {dateTime(h.date)}
                            </span>
                            <span className="flex-1 font-mono text-xs">{h.label}</span>
                            {h.cancelled ? (
                              <Badge variant="danger">{t("invoices.cancelled")}</Badge>
                            ) : (
                              <span className="font-mono font-semibold text-warning tabular">
                                +{money(h.amount)}
                              </span>
                            )}
                          </button>
                        </li>
                      ) : (
                        <li key={`p${h.id}`} className="flex items-center gap-3 px-3 py-2">
                          <span className="w-32 shrink-0 font-mono text-xs text-muted-foreground tabular">
                            {dateTime(h.date)}
                          </span>
                          <span className="flex flex-1 items-center gap-1.5 text-xs">
                            {h.method === "card" ? (
                              <CreditCard className="size-3.5" />
                            ) : (
                              <Banknote className="size-3.5" />
                            )}
                            {t("customers.payment")} {h.label && `· ${h.label}`}
                          </span>
                          <span className="font-mono font-semibold text-success tabular">
                            −{money(h.amount)}
                          </span>
                          {isAdmin && (
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="hover:text-destructive"
                              aria-label={t("common.delete")}
                              onClick={async () => {
                                try {
                                  const res = await api.customers.removePayment(c.id, h.id);
                                  queryClient.setQueryData(qk.customer(c.id), res);
                                  refresh();
                                } catch (e) {
                                  toast.error(e instanceof Error ? e.message : String(e));
                                }
                              }}
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </li>
                      ),
                    )}
                  </ul>
                </div>
              </div>
              <div className="space-y-3 rounded-xl border p-4">
                <div className="flex items-center gap-2 font-semibold">
                  <HandCoins className="size-4 text-primary" /> {t("customers.recordPayment")}
                </div>
                <Input
                  inputMode="decimal"
                  placeholder="0,000"
                  value={amount}
                  disabled={c.balance <= 0}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && void pay()}
                  className="h-12 font-mono text-xl tabular"
                />
                <Button
                  size="sm"
                  variant="soft"
                  className="w-full"
                  disabled={c.balance <= 0}
                  onClick={() => setAmount(toInputTND(c.balance))}
                >
                  {t("customers.payAll", { amount: money(c.balance) })}
                </Button>
                <div className="grid grid-cols-2 gap-2">
                  {(["cash", "card"] as const).map((m) => (
                    <button
                      key={m}
                      onClick={() => setMethod(m)}
                      className={cn(
                        "rounded-lg border-2 p-2 text-xs font-semibold",
                        method === m
                          ? "border-primary bg-primary-soft text-primary"
                          : "border-border",
                      )}
                    >
                      {t(`payment.${m}`)}
                    </button>
                  ))}
                </div>
                <Input
                  placeholder={t("products.note")}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                />
                {amountM > c.balance && (
                  <p className="text-xs text-destructive">{t("customers.tooMuch")}</p>
                )}
                <Button
                  variant="brand"
                  className="w-full"
                  disabled={!valid || busy}
                  onClick={() => void pay()}
                >
                  {t("common.save")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {openSale && (
        <InvoiceDetailDialog sale={openSale} onOpenChange={(o) => !o && setOpenSale(null)} />
      )}
    </>
  );
}

type HistoryRow =
  | { kind: "sale"; id: number; date: number; label: string; amount: number; cancelled: boolean }
  | {
      kind: "payment";
      id: number;
      date: number;
      label: string;
      amount: number;
      method: "cash" | "card";
    };

function mergeHistory(d: NonNullable<ReturnType<typeof useCustomerDetail>["data"]>): HistoryRow[] {
  const sales: HistoryRow[] = d.sales
    .filter((s) => s.creditAmount > 0 || s.status === "cancelled")
    .map((s) => ({
      kind: "sale",
      id: s.id,
      date: s.date,
      label: s.number,
      amount: s.creditAmount,
      cancelled: s.status === "cancelled",
    }));
  const payments: HistoryRow[] = d.payments.map((p) => ({
    kind: "payment",
    id: p.id,
    date: p.date,
    label: p.note,
    amount: p.amount,
    method: p.method,
  }));
  return [...sales, ...payments].sort((a, b) => b.date - a.date);
}
