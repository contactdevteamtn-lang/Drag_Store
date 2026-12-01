import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Minus, Percent, Plus, ScanBarcode, Search, ShoppingBag, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProductVisual } from "@/components/app/ProductVisual";
import { ScanStatus, ScanToolbar } from "@/components/app/ScanSources";
import { api } from "@/lib/api";
import { beep } from "@/lib/scan-bus";
import type { Product } from "@/lib/types";
import { useScanInput } from "@/hooks/useBarcodeScanner";
import { useIsAdmin } from "@/store/session";
import { useFormat } from "@/hooks/useFormat";
import { useCategories, useCustomersQuery, useProducts, useSettings } from "@/hooks/useStoreData";
import { useCart, type CartLine } from "@/store/cart";
import { computeTotals } from "@/utils/invoice";
import { cn } from "@/lib/utils";
import { PaymentDialog } from "./PaymentDialog";

export function POSPage() {
  const { t, money, productName, categoryName } = useFormat();
  const allProducts = useProducts();
  const products = useMemo(() => allProducts.filter((p) => p.active), [allProducts]);
  const { list: categories, byId } = useCategories();
  const settings = useSettings();
  useCustomersQuery(); // preload customer accounts so a credit sale is instant
  const { lines, globalDiscountPct, add, setGlobalDiscount, clear } = useCart();
  const [category, setCategory] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [payOpen, setPayOpen] = useState(false);
  // Phones / tablets: the cart is a full-screen panel opened from the bottom bar.
  const [cartOpen, setCartOpen] = useState(false);
  const isAdmin = useIsAdmin();
  // Sellers are capped by the store setting (also enforced by the server).
  const maxDiscount = isAdmin ? 100 : (settings?.sellerMaxDiscountPct ?? 100);
  const [lastAdded, setLastAdded] = useState<number | null>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  const timbre = settings?.applyTimbre ? settings.timbre : 0;
  const totals = useMemo(
    () => computeTotals(lines, globalDiscountPct, timbre),
    [lines, globalDiscountPct, timbre],
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products
      .filter((p) => category === "all" || p.categoryId === category)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.nameAr.includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          p.barcode.includes(q),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [products, category, search]);

  const addProduct = useCallback(
    (p: Product, silent = false) => {
      const res = add(p);
      const name = productName(p);
      if (res === "added") {
        setLastAdded(p.id ?? null);
        if (!silent) toast.success(t("pos.added", { name }), { duration: 1200 });
      } else if (res === "out_of_stock") toast.error(t("pos.outOfStockToast", { name }));
      else toast.warning(t("pos.maxReached", { name }));
    },
    [add, productName, t],
  );

  const handleCode = useCallback(
    async (code: string) => {
      // Local list first (instant); fall back to the server for products added since the last refresh.
      const p =
        products.find((x) => x.barcode === code) ??
        (await api.products.byBarcode(code).catch(() => undefined));
      beep(Boolean(p && p.stock > 0));
      if (p) addProduct(p);
      else toast.error(t("pos.notFound", { code }));
    },
    [addProduct, products, t],
  );

  // Scanner (USB / Bluetooth / serial), paired phone, camera or manual entry.
  useScanInput((code) => void handleCode(code), { enabled: !payOpen });

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "F2") {
        e.preventDefault();
        if (useCart.getState().lines.length > 0) setPayOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onSearchEnter = () => {
    const q = search.trim();
    if (!q) return;
    const exact = products.find((p) => p.barcode === q);
    const target = exact ?? (filtered.length === 1 ? filtered[0] : undefined);
    if (target) {
      addProduct(target);
      setSearch("");
    } else if (/^\d{8,14}$/.test(q)) {
      toast.error(t("pos.notFound", { code: q }));
    }
  };

  const cartCount = lines.reduce((s, l) => s + l.qty, 0);

  return (
    <div className="grid min-h-0 grid-cols-1 lg:h-full lg:grid-cols-[minmax(0,1fr)_400px] xl:grid-cols-[minmax(0,1fr)_440px]">
      {/* Products */}
      <section className="flex min-h-0 min-w-0 flex-col">
        <div className="space-y-3 border-b bg-card/60 p-4">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                ref={searchRef}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && onSearchEnter()}
                placeholder={t("pos.searchPlaceholder")}
                className="h-11 ps-9 pe-9 text-base"
              />
              {search && (
                <button
                  onClick={() => setSearch("")}
                  className="absolute end-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  aria-label={t("common.close")}
                >
                  <X className="size-4" />
                </button>
              )}
            </div>
            <ScanToolbar compact />
          </div>
          <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-thin">
            <CategoryChip
              active={category === "all"}
              onClick={() => setCategory("all")}
              label={t("common.all")}
              count={products.length}
            />
            {categories.map((c) => (
              <CategoryChip
                key={c.id}
                active={category === c.id}
                onClick={() => setCategory(c.id)}
                label={categoryName(c)}
                count={products.filter((p) => p.categoryId === c.id).length}
                hue={c.hue}
              />
            ))}
            <ScanStatus />
          </div>
        </div>
        <div className="min-h-0 flex-1 p-3 sm:p-4 lg:overflow-y-auto scrollbar-thin">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {filtered.map((p) => {
              const out = p.stock <= 0;
              const low = !out && p.stock <= p.minStock;
              return (
                <button
                  key={p.id}
                  onClick={() => addProduct(p, true)}
                  disabled={out}
                  className={cn(
                    "group relative flex flex-col rounded-2xl border bg-card p-2.5 text-start shadow-card transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-lift active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0",
                    lastAdded === p.id && "animate-pop border-primary/50",
                  )}
                >
                  <div className="relative">
                    <ProductVisual
                      name={p.name}
                      format={p.format}
                      image={p.image}
                      category={byId.get(p.categoryId)}
                    />
                    <span
                      className={cn(
                        "absolute end-1.5 top-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular shadow-card",
                        out
                          ? "bg-destructive text-destructive-foreground"
                          : low
                            ? "bg-warning text-warning-foreground"
                            : "bg-card/90 text-muted-foreground",
                      )}
                    >
                      {out ? t("pos.outOfStock") : p.stock}
                    </span>
                  </div>
                  <div className="mt-2 line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-tight">
                    {productName(p)}
                  </div>
                  <div className="truncate text-xs text-muted-foreground">
                    {p.brand} · {p.format}
                  </div>
                  <div className="mt-auto pt-2 font-mono text-sm font-semibold whitespace-nowrap text-primary tabular">
                    {money(p.salePrice)}
                  </div>
                </button>
              );
            })}
          </div>
          {filtered.length === 0 && (
            <div className="py-16 text-center text-muted-foreground">{t("common.noData")}</div>
          )}
        </div>
      </section>

      {/* Cart */}
      <aside
        className={cn(
          "flex-col bg-card lg:static lg:z-auto lg:flex lg:min-h-0 lg:border-s",
          // below lg: full-screen panel between the top bar and the bottom navigation
          "fixed inset-x-0 top-14 bottom-14 z-30",
          cartOpen ? "flex" : "hidden",
        )}
      >
        <div className="flex items-center justify-between gap-2 border-b px-4 py-3">
          <div className="flex items-center gap-2">
            <ShoppingBag className="size-5 text-primary" />
            <h2 className="text-lg font-bold">{t("pos.cart")}</h2>
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary tabular">
              {cartCount}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={clear} disabled={lines.length === 0}>
              <Trash2 /> {t("pos.clear")}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="lg:hidden"
              onClick={() => setCartOpen(false)}
              aria-label={t("common.close")}
            >
              <X />
            </Button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
          {lines.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 p-8 text-center text-muted-foreground">
              <div className="flex size-16 items-center justify-center rounded-2xl bg-muted">
                <ScanBarcode className="size-8" />
              </div>
              <div className="font-semibold text-foreground">{t("pos.emptyCart")}</div>
              <div className="text-sm">{t("pos.emptyCartHint")}</div>
            </div>
          ) : (
            <ul className="divide-y">
              {lines.map((l, i) => (
                <CartRow
                  key={l.productId}
                  line={l}
                  total={totals.lineTotals[i] ?? 0}
                  maxDiscount={maxDiscount}
                />
              ))}
            </ul>
          )}
        </div>
        <div className="space-y-2 border-t bg-muted/40 p-4">
          <div className="flex items-center justify-between gap-3 text-sm">
            <label htmlFor="gdisc" className="text-muted-foreground">
              {t("pos.globalDiscount")}
            </label>
            <Input
              id="gdisc"
              type="number"
              min={0}
              max={maxDiscount}
              value={globalDiscountPct || ""}
              placeholder="0"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v > maxDiscount) toast.warning(t("pos.maxDiscount", { pct: maxDiscount }));
                setGlobalDiscount(Math.min(v, maxDiscount));
              }}
              className="h-8 w-20 text-end font-mono"
            />
          </div>
          <TotalRow label={t("pos.subtotalHT")} value={money(totals.totalHT)} />
          <TotalRow label={t("pos.vat")} value={money(totals.totalVAT)} />
          {totals.discountTotal > 0 && (
            <TotalRow label={t("pos.discount")} value={`-${money(totals.discountTotal)}`} accent />
          )}
          <TotalRow label={t("pos.timbre")} value={money(totals.timbre)} />
          <div className="flex items-end justify-between border-t pt-3">
            <span className="font-semibold">{t("pos.totalTTC")}</span>
            <span className="font-mono text-3xl font-bold text-foreground tabular">
              {money(totals.totalTTC)}
            </span>
          </div>
          <Button
            variant="hero"
            size="xl"
            className="mt-2 w-full text-lg"
            disabled={lines.length === 0}
            onClick={() => setPayOpen(true)}
          >
            {t("pos.pay")}{" "}
            <kbd className="rounded bg-accent-foreground/10 px-1.5 py-0.5 font-mono text-xs">
              F2
            </kbd>
          </Button>
        </div>
      </aside>

      {/* Phones / tablets: total and checkout always reachable above the bottom navigation */}
      <div className="no-print fixed inset-x-0 bottom-14 z-30 flex items-center gap-2 border-t bg-card/95 p-2 backdrop-blur lg:hidden">
        <Button
          variant="outline"
          className="h-12 flex-1 justify-between gap-2 px-3"
          onClick={() => setCartOpen((o) => !o)}
          aria-expanded={cartOpen}
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="text-primary" />
            <span className="rounded-full bg-primary-soft px-2 py-0.5 text-xs font-semibold text-primary tabular">
              {cartCount}
            </span>
          </span>
          <span className="font-mono text-base font-bold tabular">{money(totals.totalTTC)}</span>
        </Button>
        <Button
          variant="hero"
          className="h-12 px-5"
          disabled={lines.length === 0}
          onClick={() => {
            setCartOpen(false);
            setPayOpen(true);
          }}
        >
          {t("pos.pay")}
        </Button>
      </div>

      <PaymentDialog open={payOpen} onOpenChange={setPayOpen} totalTTC={totals.totalTTC} />
    </div>
  );
}

function CategoryChip({
  active,
  onClick,
  label,
  count,
  hue,
}: {
  active: boolean;
  onClick: () => void;
  label: string;
  count: number;
  hue?: number;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "flex shrink-0 items-center gap-2 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-colors",
        active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-muted",
      )}
    >
      {hue != null && (
        <span className="size-2 rounded-full" style={{ background: `oklch(0.7 0.13 ${hue})` }} />
      )}
      {label}
      <span className={cn("text-xs tabular", active ? "opacity-80" : "text-muted-foreground")}>
        {count}
      </span>
    </button>
  );
}

function TotalRow({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className={cn("font-mono tabular", accent && "text-success")}>{value}</span>
    </div>
  );
}

function CartRow({
  line,
  total,
  maxDiscount,
}: {
  line: CartLine;
  total: number;
  maxDiscount: number;
}) {
  const { t, money, productName } = useFormat();
  const { setQty, remove, setDiscount } = useCart();
  const [showDiscount, setShowDiscount] = useState(line.discountPct > 0);
  return (
    <li className="animate-rise px-4 py-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium">{productName(line)}</div>
          <div className="font-mono text-xs text-muted-foreground tabular">
            {money(line.unitPrice)} · TVA {line.vatRate}%
            {line.discountPct > 0 && <span className="text-success"> · -{line.discountPct}%</span>}
          </div>
        </div>
        <div className="font-mono text-sm font-semibold tabular">{money(total)}</div>
      </div>
      <div className="mt-2 flex items-center gap-2">
        <div className="flex items-center rounded-lg border bg-background" dir="ltr">
          <button
            className="flex size-8 items-center justify-center hover:bg-muted"
            onClick={() => setQty(line.productId, line.qty - 1)}
            aria-label="-"
          >
            <Minus className="size-3.5" />
          </button>
          <input
            value={line.qty}
            inputMode="numeric"
            onChange={(e) => setQty(line.productId, Number(e.target.value.replace(/\D/g, "")) || 1)}
            className="w-10 bg-transparent text-center font-mono text-sm tabular outline-none"
          />
          <button
            className="flex size-8 items-center justify-center hover:bg-muted disabled:opacity-40"
            disabled={line.qty >= line.stock}
            onClick={() => setQty(line.productId, line.qty + 1)}
            aria-label="+"
          >
            <Plus className="size-3.5" />
          </button>
        </div>
        {showDiscount ? (
          <div className="flex items-center gap-1">
            <Input
              type="number"
              min={0}
              max={maxDiscount}
              autoFocus
              value={line.discountPct || ""}
              placeholder="0"
              onChange={(e) => {
                const v = Number(e.target.value);
                if (v > maxDiscount) toast.warning(t("pos.maxDiscount", { pct: maxDiscount }));
                setDiscount(line.productId, Math.min(v, maxDiscount));
              }}
              className="h-8 w-16 text-end font-mono"
              aria-label={t("pos.lineDiscount")}
            />
            <Percent className="size-3.5 text-muted-foreground" />
          </div>
        ) : (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setShowDiscount(true)}
            className="text-xs text-muted-foreground"
          >
            <Percent /> {t("pos.discount")}
          </Button>
        )}
        <Button
          variant="ghost"
          size="icon-sm"
          className="ms-auto text-muted-foreground hover:text-destructive"
          onClick={() => remove(line.productId)}
          aria-label={t("common.delete")}
        >
          <Trash2 />
        </Button>
      </div>
    </li>
  );
}
