import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertTriangle,
  Boxes,
  PackageX,
  Pencil,
  Plus,
  Search,
  Trash2,
  Warehouse,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/app/PageHeader";
import { DataTable } from "@/components/app/DataTable";
import { ProductVisual } from "@/components/app/ProductVisual";
import { StockBadge, stockState, type StockState } from "@/components/app/StockBadge";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import { KpiCard } from "@/components/app/KpiCard";
import type { Product } from "@/lib/types";
import { api } from "@/lib/api";
import { useFormat } from "@/hooks/useFormat";
import { qk, useCategories, useProducts } from "@/hooks/useStoreData";
import { useIsAdmin } from "@/store/session";
import { marginPct } from "@/utils/invoice";
import { cn } from "@/lib/utils";
import { ProductFormDialog } from "./ProductFormDialog";
import { StockAdjustDialog } from "./StockAdjustDialog";

export function ProductsPage() {
  const { t, money, productName, categoryName, num } = useFormat();
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const products = useProducts();
  const { list: categories, byId } = useCategories();
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | StockState>("all");
  const [editing, setEditing] = useState<Product | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [adjusting, setAdjusting] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState<Product | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(
      (p) =>
        (category === "all" || p.categoryId === category) &&
        (stockFilter === "all" || stockState(p.stock, p.minStock) === stockFilter) &&
        (!q ||
          p.name.toLowerCase().includes(q) ||
          p.nameAr.includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.barcode.includes(q)),
    );
  }, [products, search, category, stockFilter]);

  const outCount = products.filter((p) => p.stock <= 0).length;
  const lowCount = products.filter((p) => p.stock > 0 && p.stock <= p.minStock).length;
  const stockValue = products.reduce((s, p) => s + p.stock * p.purchasePrice, 0);
  const units = products.reduce((s, p) => s + p.stock, 0);

  const columns = useMemo<ColumnDef<Product, unknown>[]>(() => {
    const cols: ColumnDef<Product, unknown>[] = [
      {
        id: "product",
        header: t("products.name"),
        accessorFn: (p) => productName(p),
        cell: ({ row }) => {
          const p = row.original;
          return (
            <div className="flex items-center gap-3">
              <ProductVisual
                name={p.name}
                format={p.format}
                image={p.image}
                category={byId.get(p.categoryId)}
                size="sm"
              />
              <div className="min-w-0">
                <div className="truncate font-medium">{productName(p)}</div>
                <div className="font-mono text-xs text-muted-foreground">{p.barcode}</div>
              </div>
            </div>
          );
        },
      },
      {
        id: "brand",
        header: t("products.brand"),
        accessorFn: (p) => p.brand,
        cell: ({ row }) => (
          <span className="text-muted-foreground">
            {row.original.brand} · {row.original.format}
          </span>
        ),
      },
      {
        id: "category",
        header: t("products.category"),
        accessorFn: (p) => categoryName(byId.get(p.categoryId)),
        cell: ({ getValue }) => <Badge variant="muted">{getValue<string>()}</Badge>,
      },
      {
        id: "price",
        header: t("products.salePrice"),
        accessorFn: (p) => p.salePrice,
        cell: ({ row }) => (
          <span className="font-mono font-semibold tabular">{money(row.original.salePrice)}</span>
        ),
      },
    ];
    if (isAdmin) {
      cols.push(
        {
          id: "purchase",
          header: t("products.purchasePrice"),
          accessorFn: (p) => p.purchasePrice,
          cell: ({ row }) => (
            <span className="font-mono text-muted-foreground tabular">
              {money(row.original.purchasePrice)}
            </span>
          ),
        },
        {
          id: "margin",
          header: t("products.margin"),
          accessorFn: (p) => marginPct(p.purchasePrice, p.salePrice, p.vatRate),
          cell: ({ getValue }) => {
            const m = getValue<number>();
            return (
              <span
                className={cn(
                  "font-mono tabular",
                  m < 15 ? "text-warning-foreground dark:text-warning" : "text-success",
                )}
              >
                {m.toFixed(1)}%
              </span>
            );
          },
        },
      );
    }
    cols.push(
      {
        id: "vat",
        header: t("products.vatRate"),
        accessorFn: (p) => p.vatRate,
        cell: ({ getValue }) => <span className="font-mono text-xs">{getValue<number>()}%</span>,
      },
      {
        id: "stock",
        header: t("products.stock"),
        accessorFn: (p) => p.stock,
        cell: ({ row }) => <StockBadge stock={row.original.stock} min={row.original.minStock} />,
      },
    );
    if (isAdmin) {
      cols.push({
        id: "actions",
        header: "",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setAdjusting(row.original)}
              aria-label={t("products.adjust")}
            >
              <Warehouse />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => {
                setEditing(row.original);
                setFormOpen(true);
              }}
              aria-label={t("common.edit")}
            >
              <Pencil />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="hover:text-destructive"
              onClick={() => setDeleting(row.original)}
              aria-label={t("common.delete")}
            >
              <Trash2 />
            </Button>
          </div>
        ),
      });
    }
    return cols;
  }, [t, money, productName, categoryName, byId, isAdmin]);

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("products.title")}
        subtitle={t("products.subtitle", { count: products.length })}
        actions={
          isAdmin ? (
            <Button
              variant="brand"
              onClick={() => {
                setEditing(null);
                setFormOpen(true);
              }}
            >
              <Plus /> {t("products.new")}
            </Button>
          ) : (
            <Badge variant="muted" className="gap-1.5 py-1">
              <Lock className="size-3" /> {t("products.readOnly")}
            </Badge>
          )
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={Boxes}
          label={t("products.references")}
          value={num(products.length)}
          hint={`${num(units)} u.`}
        />
        {isAdmin && (
          <KpiCard
            icon={Warehouse}
            label={t("products.stockValue")}
            value={money(stockValue)}
            tone="accent"
          />
        )}
        <KpiCard
          icon={PackageX}
          label={t("products.out")}
          value={num(outCount)}
          tone="danger"
          onClick={() => setStockFilter("out")}
        />
        <KpiCard
          icon={AlertTriangle}
          label={t("products.low")}
          value={num(lowCount)}
          tone="warning"
          onClick={() => setStockFilter("low")}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <div className="relative min-w-60 flex-1">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("pos.searchPlaceholder")}
            className="ps-9"
          />
        </div>
        <select
          value={category}
          onChange={(e) => setCategory(e.target.value)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="all">
            {t("products.category")} : {t("common.all")}
          </option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {categoryName(c)}
            </option>
          ))}
        </select>
        <select
          value={stockFilter}
          onChange={(e) => setStockFilter(e.target.value as "all" | StockState)}
          className="h-9 rounded-md border border-input bg-card px-3 text-sm"
        >
          <option value="all">
            {t("products.filterStock")} : {t("common.all")}
          </option>
          <option value="out">{t("products.out")}</option>
          <option value="low">{t("products.low")}</option>
          <option value="ok">{t("products.ok")}</option>
        </select>
      </div>

      <DataTable
        data={filtered}
        columns={columns}
        onRowClick={
          isAdmin
            ? (p) => {
                setEditing(p);
                setFormOpen(true);
              }
            : undefined
        }
        rowClassName={(p) => (p.stock <= 0 ? "bg-destructive-soft/30" : "")}
      />

      {isAdmin && (
        <>
          <ProductFormDialog open={formOpen} onOpenChange={setFormOpen} product={editing} />
          <StockAdjustDialog product={adjusting} onOpenChange={(o) => !o && setAdjusting(null)} />
          <ConfirmDialog
            open={deleting != null}
            onOpenChange={(o) => !o && setDeleting(null)}
            title={t("common.delete")}
            description={t("products.deleteConfirm", {
              name: deleting ? productName(deleting) : "",
            })}
            confirmLabel={t("common.delete")}
            onConfirm={async () => {
              if (!deleting) return;
              try {
                await api.products.remove(deleting.id);
                void queryClient.invalidateQueries({ queryKey: qk.products });
                toast.success(t("products.deleted"));
              } catch (e) {
                toast.error(e instanceof Error ? e.message : String(e));
              }
            }}
          />
        </>
      )}
    </div>
  );
}
