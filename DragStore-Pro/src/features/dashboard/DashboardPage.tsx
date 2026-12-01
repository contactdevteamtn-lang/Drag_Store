import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, Coins, ReceiptText, ShoppingBasket, TrendingUp } from "lucide-react";
import { PageHeader, Panel } from "@/components/app/PageHeader";
import { KpiCard } from "@/components/app/KpiCard";
import { StockBadge } from "@/components/app/StockBadge";
import { ProductVisual } from "@/components/app/ProductVisual";
import { Badge } from "@/components/ui/badge";
import type { Sale } from "@/lib/types";
import { useFormat } from "@/hooks/useFormat";
import { useCategories, useProducts, useSales, useSettings } from "@/hooks/useStoreData";
import { cn } from "@/lib/utils";

const DAY = 86_400_000;
const PERIODS = [7, 30, 90] as const;
const CHART_COLORS = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
  "var(--chart-6)",
  "var(--chart-7)",
];

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

const sumRevenue = (list: Sale[]) => list.reduce((s, x) => s + x.totalTTC, 0);
const sumProfit = (list: Sale[]) => list.reduce((s, x) => s + (x.totalHT - x.cost), 0);

export function DashboardPage() {
  const { t, money, num, shortDay, time, productName, categoryName } = useFormat();
  const settings = useSettings();
  const { byId } = useCategories();
  const [period, setPeriod] = useState<(typeof PERIODS)[number]>(30);
  const today = startOfDay(Date.now());
  const since = today - (period - 1) * DAY;

  // Rounded to the minute so the query key is stable between renders.
  const rangeEnd = Math.ceil(Date.now() / 60_000) * 60_000 + 60_000;
  const sales = useSales(Math.min(since, today - DAY), rangeEnd);
  const products = useProducts();

  const data = useMemo(() => {
    const paid = sales.filter((s) => s.status === "paid");
    const inPeriod = paid.filter((s) => s.date >= since);
    const todaySales = paid.filter((s) => s.date >= today);
    const yesterday = paid.filter((s) => s.date >= today - DAY && s.date < today);
    const revenueToday = sumRevenue(todaySales);
    const revenueYesterday = sumRevenue(yesterday);
    const trend =
      revenueYesterday > 0 ? ((revenueToday - revenueYesterday) / revenueYesterday) * 100 : null;

    const days = new Map<number, { revenue: number; profit: number; count: number }>();
    for (let d = since; d <= today; d += DAY)
      days.set(startOfDay(d), { revenue: 0, profit: 0, count: 0 });
    const cat = new Map<string, number>();
    const hours = new Array<number>(24).fill(0);
    const top = new Map<
      number,
      { qty: number; revenue: number; name: string; nameAr: string; categoryId: string }
    >();
    for (const s of inPeriod) {
      const k = startOfDay(s.date);
      const bucket = days.get(k);
      if (bucket) {
        bucket.revenue += s.totalTTC;
        bucket.profit += s.totalHT - s.cost;
        bucket.count += 1;
      }
      const h = new Date(s.date).getHours();
      hours[h] = (hours[h] ?? 0) + 1;
      for (const l of s.lines) {
        cat.set(l.categoryId, (cat.get(l.categoryId) ?? 0) + l.total);
        const cur = top.get(l.productId) ?? {
          qty: 0,
          revenue: 0,
          name: l.name,
          nameAr: l.nameAr,
          categoryId: l.categoryId,
        };
        cur.qty += l.qty;
        cur.revenue += l.total;
        top.set(l.productId, cur);
      }
    }
    return {
      revenueToday,
      trend,
      countToday: todaySales.length,
      avgBasket: todaySales.length ? revenueToday / todaySales.length : 0,
      profitToday: sumProfit(todaySales),
      periodRevenue: sumRevenue(inPeriod),
      periodProfit: sumProfit(inPeriod),
      byDay: [...days.entries()].map(([d, v]) => ({
        day: shortDay(d),
        revenue: v.revenue / 1000,
        profit: v.profit / 1000,
        count: v.count,
      })),
      byCategory: [...cat.entries()]
        .map(([id, v]) => ({ id, name: categoryName(byId.get(id)), value: v / 1000 }))
        .sort((a, b) => b.value - a.value),
      byHour: hours
        .map((c, h) => ({ hour: `${h}h`, avg: Number((c / period).toFixed(1)) }))
        .slice(7, 23),
      top: [...top.entries()]
        .map(([id, v]) => ({ id, ...v }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 6),
      recent: [...paid].sort((a, b) => b.date - a.date).slice(0, 6),
    };
  }, [sales, since, today, period, shortDay, categoryName, byId]);

  const alerts = products
    .filter((p) => p.stock <= p.minStock)
    .sort((a, b) => a.stock - a.minStock - (b.stock - b.minStock));
  const outCount = products.filter((p) => p.stock <= 0).length;
  const tooltipStyle = {
    background: "var(--popover)",
    border: "1px solid var(--border)",
    borderRadius: 12,
    color: "var(--popover-foreground)",
    fontSize: 12,
  };
  const moneyTick = (v: number) => `${v.toFixed(0)}`;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("dashboard.title")}
        subtitle={t("dashboard.subtitle", { store: settings?.name ?? "" })}
        actions={
          <div className="flex rounded-xl border bg-card p-1">
            {PERIODS.map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={cn(
                  "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors",
                  period === p
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {t("dashboard.days", { count: p })}
              </button>
            ))}
          </div>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <div className="relative overflow-hidden rounded-2xl bg-brand p-5 text-primary-foreground shadow-lift xl:col-span-1">
          <div className="text-sm opacity-80">{t("dashboard.revenueToday")}</div>
          <div className="mt-2 font-mono text-2xl font-semibold tabular">
            {money(data.revenueToday)}
          </div>
          {data.trend != null && (
            <div className="mt-1 text-xs opacity-90" dir="ltr">
              {data.trend >= 0 ? "▲" : "▼"} {Math.abs(data.trend).toFixed(1)}%{" "}
              <span className="opacity-75">{t("dashboard.vsYesterday")}</span>
            </div>
          )}
          <Coins className="absolute -bottom-4 -end-4 size-24 opacity-10" />
        </div>
        <KpiCard
          icon={ReceiptText}
          label={t("dashboard.tickets")}
          value={num(data.countToday)}
          hint={t("common.today")}
        />
        <KpiCard
          icon={ShoppingBasket}
          label={t("dashboard.avgBasket")}
          value={money(data.avgBasket)}
          tone="accent"
        />
        <KpiCard
          icon={TrendingUp}
          label={t("dashboard.profitToday")}
          value={money(data.profitToday)}
          tone="success"
        />
        <Link to="/products" className="block">
          <KpiCard
            icon={AlertTriangle}
            label={t("dashboard.stockAlerts")}
            value={num(alerts.length)}
            tone="danger"
            hint={`${t("dashboard.outOfStock", { count: outCount })} · ${t("dashboard.lowStock", { count: alerts.length - outCount })}`}
          />
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 [&>*]:min-w-0">
        <Panel
          title={t("dashboard.salesByDay")}
          subtitle={`${t("dashboard.periodRevenue")} : ${money(data.periodRevenue)} · ${t("dashboard.periodProfit")} : ${money(data.periodProfit)}`}
          className="xl:col-span-2"
        >
          <div className="h-72" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.byDay} margin={{ left: -10, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-1)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-1)" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="prof" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--chart-2)" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="var(--chart-2)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="day"
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  minTickGap={16}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  tickFormatter={moneyTick}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(v: number, name) => [
                    money(v * 1000),
                    name === "revenue" ? t("dashboard.revenue") : t("dashboard.profit"),
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="revenue"
                  stroke="var(--chart-1)"
                  strokeWidth={2.5}
                  fill="url(#rev)"
                />
                <Area
                  type="monotone"
                  dataKey="profit"
                  stroke="var(--chart-2)"
                  strokeWidth={2}
                  fill="url(#prof)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title={t("dashboard.byCategory")} subtitle={t("dashboard.days", { count: period })}>
          <div className="h-48" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.byCategory}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  isAnimationActive={false}
                  paddingAngle={2}
                  stroke="var(--card)"
                >
                  {data.byCategory.map((c, i) => (
                    <Cell key={c.id} fill={CHART_COLORS[i % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} formatter={(v: number) => money(v * 1000)} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <ul className="mt-3 space-y-1.5 text-sm">
            {data.byCategory.map((c, i) => (
              <li key={c.id} className="flex items-center gap-2">
                <span
                  className="size-2.5 rounded-full"
                  style={{ background: CHART_COLORS[i % CHART_COLORS.length] }}
                />
                <span className="flex-1 truncate">{c.name}</span>
                <span className="font-mono text-xs text-muted-foreground tabular">
                  {money(c.value * 1000)}
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-3 [&>*]:min-w-0">
        <Panel title={t("dashboard.byHour")}>
          <div className="h-56" dir="ltr">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.byHour} margin={{ left: -24, right: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                <XAxis
                  dataKey="hour"
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                  interval={1}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: "var(--muted-foreground)" }}
                  tickLine={false}
                  axisLine={false}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  cursor={{ fill: "var(--muted)" }}
                  formatter={(v: number) => [v, t("dashboard.tickets")]}
                />
                <Bar dataKey="avg" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Panel>

        <Panel title={t("dashboard.topProducts")} subtitle={t("dashboard.days", { count: period })}>
          <ol className="space-y-3">
            {data.top.map((p, i) => (
              <li key={p.id} className="flex items-center gap-3">
                <span className="w-4 font-mono text-xs text-muted-foreground">{i + 1}</span>
                <ProductVisual
                  name={p.name}
                  format=""
                  category={byId.get(p.categoryId)}
                  size="xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{productName(p)}</div>
                  <div className="text-xs text-muted-foreground">
                    {t("dashboard.qty")} {num(p.qty)}
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold whitespace-nowrap tabular">
                  {money(p.revenue)}
                </span>
              </li>
            ))}
          </ol>
        </Panel>

        <Panel
          title={t("dashboard.alerts")}
          actions={<Badge variant="danger">{alerts.length}</Badge>}
        >
          <ul className="max-h-72 space-y-2 overflow-y-auto scrollbar-thin">
            {alerts.length === 0 && (
              <li className="text-sm text-muted-foreground">{t("common.noData")}</li>
            )}
            {alerts.map((p) => (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border p-2">
                <ProductVisual
                  name={p.name}
                  format={p.format}
                  image={p.image}
                  category={byId.get(p.categoryId)}
                  size="xs"
                />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-medium">{productName(p)}</div>
                  <div className="text-xs text-muted-foreground">min. {p.minStock}</div>
                </div>
                <StockBadge stock={p.stock} min={p.minStock} />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <Panel
        title={t("dashboard.recentSales")}
        actions={
          <Link to="/invoices" className="text-sm font-medium text-primary hover:underline">
            {t("nav.invoices")}
          </Link>
        }
      >
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {data.recent.map((s) => (
            <div
              key={s.id}
              className="flex items-center justify-between rounded-xl bg-muted/60 px-4 py-3"
            >
              <div>
                <div className="font-mono text-sm font-semibold">{s.number}</div>
                <div className="text-xs text-muted-foreground">
                  {time(s.date)} · {s.userName} · {s.itemsCount} {t("common.items")}
                </div>
              </div>
              <span className="font-mono font-semibold whitespace-nowrap tabular">
                {money(s.totalTTC)}
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
