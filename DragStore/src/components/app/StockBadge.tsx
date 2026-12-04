import { Badge } from "@/components/ui/badge";
import { useFormat } from "@/hooks/useFormat";

export type StockState = "out" | "low" | "ok";

export function stockState(stock: number, min: number): StockState {
  if (stock <= 0) return "out";
  if (stock <= min) return "low";
  return "ok";
}

export function StockBadge({
  stock,
  min,
  showCount = true,
}: {
  stock: number;
  min: number;
  showCount?: boolean;
}) {
  const { t, num } = useFormat();
  const state = stockState(stock, min);
  const variant = state === "out" ? "danger" : state === "low" ? "warning" : "success";
  const label =
    state === "out" ? t("products.out") : state === "low" ? t("products.low") : t("products.ok");
  return (
    <Badge variant={variant} className="gap-1.5 font-medium tabular">
      <span className="size-1.5 rounded-full bg-current" />
      {showCount ? `${num(stock)} · ${label}` : label}
    </Badge>
  );
}
