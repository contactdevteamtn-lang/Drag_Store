import { useMemo, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { Banknote, CreditCard, Download, HandCoins, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/PageHeader";
import { DataTable } from "@/components/app/DataTable";
import type { Sale } from "@/lib/types";
import { useSale, useSales } from "@/hooks/useStoreData";
import { useFormat } from "@/hooks/useFormat";
import { InvoiceDetailDialog } from "./InvoiceDetailDialog";
import { downloadSalesCsv } from "./export-csv";

function toDateInput(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function InvoicesPage() {
  const { t, money, dateTime, num } = useFormat();
  const [from, setFrom] = useState(() => toDateInput(Date.now() - 6 * 86_400_000));
  const [to, setTo] = useState(() => toDateInput(Date.now()));
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<"all" | "paid" | "cancelled">("all");
  const [method, setMethod] = useState<"all" | "cash" | "card" | "credit">("all");
  const [selectedId, setSelectedId] = useState<number | null>(null);

  const fromTs = new Date(`${from}T00:00:00`).getTime();
  const toTs = new Date(`${to}T23:59:59.999`).getTime();
  const sales = useSales(fromTs, toTs);
  const selected = useSale(selectedId);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sales.filter(
      (s) =>
        (status === "all" || s.status === status) &&
        (method === "all" || s.paymentMethod === method) &&
        (!q ||
          s.number.toLowerCase().includes(q) ||
          s.userName.toLowerCase().includes(q) ||
          (s.customerName ?? "").toLowerCase().includes(q) ||
          s.lines.some((l) => l.barcode === q || l.name.toLowerCase().includes(q))),
    );
  }, [sales, search, status, method]);

  const paidTotal = filtered.filter((s) => s.status === "paid").reduce((a, s) => a + s.totalTTC, 0);

  const columns = useMemo<ColumnDef<Sale, unknown>[]>(
    () => [
      {
        id: "number",
        header: t("invoices.number"),
        accessorFn: (s) => s.number,
        cell: ({ getValue }) => (
          <span className="font-mono font-semibold">{getValue<string>()}</span>
        ),
      },
      {
        id: "date",
        header: t("common.date"),
        accessorFn: (s) => s.date,
        cell: ({ row }) => (
          <span className="tabular text-muted-foreground">{dateTime(row.original.date)}</span>
        ),
      },
      { id: "seller", header: t("invoices.seller"), accessorFn: (s) => s.userName },
      {
        id: "items",
        header: t("common.items"),
        accessorFn: (s) => s.itemsCount,
        cell: ({ getValue }) => <span className="font-mono tabular">{getValue<number>()}</span>,
      },
      {
        id: "payment",
        header: t("invoices.payment"),
        accessorFn: (s) => s.paymentMethod,
        cell: ({ row }) => {
          const m = row.original.paymentMethod;
          const Icon = m === "cash" ? Banknote : m === "card" ? CreditCard : HandCoins;
          return (
            <span
              className={`inline-flex items-center gap-1.5 ${m === "credit" ? "text-warning" : "text-muted-foreground"}`}
            >
              <Icon className="size-4" />
              {t(`payment.${m}`)}
              {row.original.customerName && (
                <span className="max-w-32 truncate text-xs">· {row.original.customerName}</span>
              )}
            </span>
          );
        },
      },
      {
        id: "total",
        header: t("pos.totalTTC"),
        accessorFn: (s) => s.totalTTC,
        cell: ({ row }) => (
          <span
            className={`font-mono font-semibold tabular ${row.original.status === "cancelled" ? "text-muted-foreground line-through" : ""}`}
          >
            {money(row.original.totalTTC)}
          </span>
        ),
      },
      {
        id: "status",
        header: t("common.status"),
        accessorFn: (s) => s.status,
        cell: ({ row }) => (
          <Badge variant={row.original.status === "paid" ? "success" : "danger"}>
            {row.original.status === "paid" ? t("invoices.paid") : t("invoices.cancelled")}
          </Badge>
        ),
      },
    ],
    [t, money, dateTime],
  );

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("invoices.title")}
        subtitle={t("invoices.subtitle", { count: filtered.length })}
        actions={
          <Button
            variant="outline"
            disabled={filtered.length === 0}
            onClick={() => downloadSalesCsv(filtered, `ventes_${from}_${to}.csv`, t)}
          >
            <Download /> {t("invoices.exportCsv")}
          </Button>
        }
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-2xl bg-brand p-5 text-primary-foreground shadow-lift">
          <div className="text-sm opacity-80">{t("invoices.filteredTotal")}</div>
          <div className="mt-1 font-mono text-3xl font-semibold tabular">{money(paidTotal)}</div>
        </div>
        <div className="rounded-2xl border bg-card p-5 shadow-card">
          <div className="text-sm text-muted-foreground">{t("invoices.count")}</div>
          <div className="mt-1 font-mono text-3xl font-semibold tabular">
            {num(filtered.length)}
          </div>
          <div className="text-xs text-muted-foreground">
            {num(filtered.filter((s) => s.status === "cancelled").length)} ·{" "}
            {t("invoices.cancelled")}
          </div>
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={`${t("invoices.number")}, ${t("invoices.seller")}…`}
            className="ps-9"
          />
        </div>
        <label className="text-xs text-muted-foreground">
          {t("invoices.from")}
          <Input
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
            className="mt-1 w-40"
          />
        </label>
        <label className="text-xs text-muted-foreground">
          {t("invoices.to")}
          <Input
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
            className="mt-1 w-40"
          />
        </label>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value as typeof status)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="all">
            {t("common.status")} : {t("common.all")}
          </option>
          <option value="paid">{t("invoices.paid")}</option>
          <option value="cancelled">{t("invoices.cancelled")}</option>
        </select>
        <select
          value={method}
          onChange={(e) => setMethod(e.target.value as typeof method)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
          aria-label={t("invoices.payment")}
        >
          <option value="all">
            {t("invoices.payment")} : {t("common.all")}
          </option>
          <option value="cash">{t("payment.cash")}</option>
          <option value="card">{t("payment.card")}</option>
          <option value="credit">{t("payment.credit")}</option>
        </select>
      </div>
      <DataTable data={filtered} columns={columns} onRowClick={(s) => setSelectedId(s.id)} />
      <InvoiceDetailDialog sale={selected} onOpenChange={(o) => !o && setSelectedId(null)} />
    </div>
  );
}
