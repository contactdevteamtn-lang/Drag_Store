import { useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Banknote,
  CheckCircle2,
  CreditCard,
  FileText,
  HandCoins,
  Loader2,
  Printer,
  ReceiptText,
  Search,
  UserPlus,
} from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { useFormat } from "@/hooks/useFormat";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import type { Customer, PaymentMethod, Sale } from "@/lib/types";
import { qk, useCustomersQuery } from "@/hooks/useStoreData";
import { useCart } from "@/store/cart";
import { usePrint } from "@/store/print";
import { computeChange } from "@/utils/invoice";
import { parseTND, toInputTND } from "@/utils/currency";
import { cn } from "@/lib/utils";

const QUICK_NOTES = [5000, 10000, 20000, 50000];
const METHODS: { id: PaymentMethod; icon: typeof Banknote }[] = [
  { id: "cash", icon: Banknote },
  { id: "card", icon: CreditCard },
  { id: "credit", icon: HandCoins },
];

export function PaymentDialog({
  open,
  onOpenChange,
  totalTTC,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  totalTTC: number;
}) {
  const { t, money } = useFormat();
  const queryClient = useQueryClient();
  const { lines, globalDiscountPct, clear } = useCart();
  const print = usePrint((s) => s.print);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [received, setReceived] = useState("");
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [autoPrint, setAutoPrint] = useState(true);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<Sale | null>(null);

  useEffect(() => {
    if (open) {
      setDone(null);
      setMethod("cash");
      setReceived("");
      setCustomer(null);
    }
  }, [open]);

  const receivedM = received === "" ? 0 : parseTND(received);
  const change = computeChange(totalTTC, receivedM);
  const missing = Math.max(0, totalTTC - receivedM);
  const creditAmount = Math.max(0, totalTTC - receivedM);
  const overLimit =
    customer != null &&
    customer.creditLimit > 0 &&
    customer.balance + creditAmount > customer.creditLimit;
  const canPay =
    method === "card" ||
    (method === "cash" && receivedM >= totalTTC) ||
    (method === "credit" && customer != null && receivedM < totalTTC && !overLimit);

  const validate = async () => {
    if (!canPay || lines.length === 0 || busy) return;
    setBusy(true);
    try {
      // Only ids, quantities and discounts are sent: the server prices the sale from its own catalogue.
      const sale = await api.sales.create({
        lines: lines.map((l) => ({
          productId: l.productId,
          qty: l.qty,
          discountPct: l.discountPct,
        })),
        globalDiscountPct,
        paymentMethod: method,
        cashReceived: method === "card" ? 0 : receivedM,
        customerId: method === "credit" ? customer?.id : undefined,
      });
      queryClient.setQueryData(qk.sale(sale.id), sale);
      void queryClient.invalidateQueries({ queryKey: qk.products });
      void queryClient.invalidateQueries({ queryKey: qk.sales });
      void queryClient.invalidateQueries({ queryKey: qk.alerts });
      if (method === "credit") void queryClient.invalidateQueries({ queryKey: qk.customers });
      clear();
      setDone(sale);
      toast.success(t("payment.success"), { description: sale.number });
      if (autoPrint) print("ticket", sale.id);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
      void queryClient.invalidateQueries({ queryKey: qk.products }); // e.g. stock changed on another till
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        {done ? (
          <div className="space-y-6 py-2 text-center">
            <div className="mx-auto flex size-16 animate-pop items-center justify-center rounded-full bg-success-soft text-success">
              <CheckCircle2 className="size-9" />
            </div>
            <div>
              <DialogTitle className="text-2xl">{t("payment.success")}</DialogTitle>
              <DialogDescription className="mt-1 font-mono">
                {t("payment.successSub", { number: done.number })}
              </DialogDescription>
            </div>
            <div className="grid grid-cols-2 gap-3 rounded-2xl bg-muted p-4 text-start">
              <div>
                <div className="text-xs text-muted-foreground">{t("pos.totalTTC")}</div>
                <div className="font-mono text-lg font-semibold tabular">
                  {money(done.totalTTC)}
                </div>
              </div>
              {done.paymentMethod === "cash" && (
                <div>
                  <div className="text-xs text-muted-foreground">{t("payment.change")}</div>
                  <div className="font-mono text-lg font-semibold text-success tabular">
                    {money(done.change)}
                  </div>
                </div>
              )}
              {done.paymentMethod === "credit" && (
                <div>
                  <div className="text-xs text-muted-foreground">
                    {t("payment.onAccount", { name: done.customerName ?? "" })}
                  </div>
                  <div className="font-mono text-lg font-semibold text-warning tabular">
                    {money(done.creditAmount)}
                  </div>
                </div>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-3">
              <Button variant="outline" onClick={() => print("ticket", done.id)}>
                <ReceiptText /> {t("payment.printTicket80")}
              </Button>
              <Button variant="outline" onClick={() => print("a4", done.id)}>
                <FileText /> {t("payment.printA4")}
              </Button>
              <Button variant="brand" onClick={() => onOpenChange(false)}>
                {t("payment.newSale")}
              </Button>
            </div>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>{t("payment.title")}</DialogTitle>
              <DialogDescription>{t("pos.shortcuts")}</DialogDescription>
            </DialogHeader>
            <div className="rounded-2xl bg-brand p-5 text-primary-foreground">
              <div className="text-xs uppercase tracking-wider opacity-80">
                {t("payment.toPay")}
              </div>
              <div className="font-mono text-4xl font-semibold tabular">{money(totalTTC)}</div>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {METHODS.map(({ id, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setMethod(id);
                    setReceived("");
                  }}
                  className={cn(
                    "flex flex-col items-center justify-center gap-1 rounded-xl border-2 p-3 text-sm font-semibold transition-colors sm:flex-row sm:gap-2",
                    method === id
                      ? "border-primary bg-primary-soft text-primary"
                      : "border-border hover:bg-muted",
                  )}
                >
                  <Icon className="size-5" />
                  {t(`payment.${id}`)}
                </button>
              ))}
            </div>
            {method === "cash" && (
              <div className="space-y-3">
                <label className="text-sm font-medium" htmlFor="received">
                  {t("payment.received")}
                </label>
                <Input
                  id="received"
                  autoFocus
                  inputMode="decimal"
                  placeholder="0,000"
                  value={received}
                  onChange={(e) => setReceived(e.target.value.replace(/[^\d.,]/g, ""))}
                  onKeyDown={(e) => e.key === "Enter" && void validate()}
                  className="h-14 font-mono text-2xl tabular"
                />
                <div className="grid grid-cols-5 gap-2">
                  <Button
                    variant="soft"
                    onClick={() => setReceived(toInputTND(totalTTC))}
                    className="h-11 text-xs"
                  >
                    {t("payment.exact")}
                  </Button>
                  {QUICK_NOTES.map((n) => (
                    <Button
                      key={n}
                      variant="outline"
                      onClick={() => setReceived(toInputTND(n))}
                      className="h-11 font-mono font-semibold"
                    >
                      {n / 1000} DT
                    </Button>
                  ))}
                </div>
                <div
                  className={cn(
                    "flex items-center justify-between rounded-xl p-4",
                    missing > 0
                      ? "bg-destructive-soft text-destructive"
                      : "bg-success-soft text-success",
                  )}
                >
                  <span className="text-sm font-semibold">
                    {missing > 0 ? t("payment.missing") : t("payment.change")}
                  </span>
                  <span className="font-mono text-2xl font-bold tabular">
                    {money(missing > 0 ? missing : change)}
                  </span>
                </div>
              </div>
            )}
            {method === "credit" && (
              <div className="space-y-3">
                <CustomerPicker value={customer} onChange={setCustomer} />
                {customer && (
                  <>
                    <label className="block text-sm font-medium" htmlFor="advance">
                      {t("payment.advance")}
                    </label>
                    <Input
                      id="advance"
                      inputMode="decimal"
                      placeholder="0,000"
                      value={received}
                      onChange={(e) => setReceived(e.target.value.replace(/[^\d.,]/g, ""))}
                      onKeyDown={(e) => e.key === "Enter" && void validate()}
                      className="h-12 font-mono text-xl tabular"
                    />
                    <div className="flex items-center justify-between rounded-xl bg-warning-soft p-4 text-warning-foreground">
                      <span className="text-sm font-semibold">{t("payment.creditAmount")}</span>
                      <span className="font-mono text-2xl font-bold tabular">
                        {money(creditAmount)}
                      </span>
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {t("payment.newBalance", {
                        amount: money(customer.balance + creditAmount),
                      })}
                      {customer.creditLimit > 0 &&
                        ` · ${t("customers.limit")} ${money(customer.creditLimit)}`}
                    </div>
                    {overLimit && (
                      <div className="flex items-center gap-2 rounded-xl bg-destructive-soft p-3 text-sm text-destructive">
                        <AlertTriangle className="size-4 shrink-0" /> {t("payment.overLimit")}
                      </div>
                    )}
                    {receivedM >= totalTTC && receivedM > 0 && (
                      <div className="text-xs text-destructive">{t("payment.notACredit")}</div>
                    )}
                  </>
                )}
              </div>
            )}
            <label className="flex items-center justify-between gap-3 rounded-xl border p-3 text-sm">
              <span className="flex items-center gap-2">
                <Printer className="size-4 text-muted-foreground" /> {t("payment.printTicket")}
              </span>
              <Switch checked={autoPrint} onCheckedChange={setAutoPrint} />
            </label>
            <Button
              variant="hero"
              size="xl"
              className="w-full"
              disabled={!canPay || busy}
              onClick={() => void validate()}
            >
              {busy && <Loader2 className="animate-spin" />} {t("payment.validate")}
            </Button>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}

/** Searchable customer list with a quick "new customer" form (name + phone). */
function CustomerPicker({
  value,
  onChange,
}: {
  value: Customer | null;
  onChange: (c: Customer | null) => void;
}) {
  const { t, money } = useFormat();
  const queryClient = useQueryClient();
  const customersQuery = useCustomersQuery();
  const customers = useMemo(() => customersQuery.data ?? [], [customersQuery.data]);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return customers
      .filter((c) => c.active)
      .filter(
        (c) =>
          !q ||
          c.name.toLowerCase().includes(q) ||
          c.phone.replace(/\s/g, "").includes(q.replace(/\s/g, "")),
      )
      .slice(0, 6);
  }, [customers, query]);

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-xl border-2 border-primary bg-primary-soft p-3">
        <div className="min-w-0">
          <div className="truncate font-semibold">{value.name}</div>
          <div className="text-xs text-muted-foreground">
            {value.phone || "—"} · {t("customers.balance")} {money(value.balance)}
          </div>
        </div>
        <Button size="sm" variant="outline" onClick={() => onChange(null)}>
          {t("common.edit")}
        </Button>
      </div>
    );
  }

  if (creating) {
    const valid = name.trim().length >= 2;
    const save = async () => {
      if (!valid) return;
      setBusy(true);
      try {
        const c = await api.customers.create({
          name: name.trim(),
          phone: phone.trim(),
          note: "",
          creditLimit: 0,
          active: true,
        });
        void queryClient.invalidateQueries({ queryKey: qk.customers });
        onChange(c);
      } catch (e) {
        toast.error(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    };
    return (
      <div className="space-y-2 rounded-xl border p-3">
        <div className="text-sm font-semibold">{t("customers.new")}</div>
        <Input
          autoFocus
          placeholder={t("customers.name")}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <Input
          placeholder={t("customers.phone")}
          inputMode="tel"
          value={phone}
          onChange={(e) => setPhone(e.target.value.replace(/[^0-9+ ().-]/g, ""))}
          onKeyDown={(e) => e.key === "Enter" && void save()}
        />
        <div className="flex justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setCreating(false)}>
            {t("common.cancel")}
          </Button>
          <Button size="sm" variant="brand" disabled={!valid || busy} onClick={() => void save()}>
            {t("common.save")}
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t("customers.search")}
            className="ps-9"
          />
        </div>
        <Button variant="soft" onClick={() => setCreating(true)}>
          <UserPlus /> <span className="hidden sm:inline">{t("customers.new")}</span>
        </Button>
      </div>
      <ul className="max-h-48 divide-y overflow-y-auto rounded-xl border scrollbar-thin">
        {matches.map((c) => (
          <li key={c.id}>
            <button
              type="button"
              onClick={() => onChange(c)}
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-start text-sm hover:bg-muted"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium">{c.name}</span>
                <span className="block text-xs text-muted-foreground">{c.phone || "—"}</span>
              </span>
              <span
                className={cn(
                  "font-mono text-xs tabular",
                  c.balance > 0 ? "text-warning" : "text-muted-foreground",
                )}
              >
                {money(c.balance)}
              </span>
            </button>
          </li>
        ))}
        {customersQuery.isPending ? (
          <li className="flex items-center justify-center gap-2 px-3 py-4 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> {t("common.loading")}
          </li>
        ) : (
          matches.length === 0 && (
            <li className="px-3 py-4 text-center text-sm text-muted-foreground">
              {t("common.noData")}
            </li>
          )
        )}
      </ul>
    </div>
  );
}
