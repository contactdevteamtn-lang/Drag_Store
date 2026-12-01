import type { LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Tone = "primary" | "accent" | "success" | "warning" | "danger";

const TONES: Record<Tone, string> = {
  primary: "bg-primary-soft text-primary",
  accent: "bg-accent-soft text-accent-foreground dark:text-accent",
  success: "bg-success-soft text-success",
  warning: "bg-warning-soft text-warning-foreground dark:text-warning",
  danger: "bg-destructive-soft text-destructive",
};

interface Props {
  icon: LucideIcon;
  label: string;
  value: string;
  hint?: string | undefined;
  trend?: number | null | undefined;
  tone?: Tone;
  onClick?: (() => void) | undefined;
  footer?: React.ReactNode;
}

export function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  trend,
  tone = "primary",
  onClick,
  footer,
}: Props) {
  const Comp = onClick ? "button" : "div";
  return (
    <Comp
      onClick={onClick}
      className={cn(
        "animate-rise rounded-2xl border bg-card p-5 text-start shadow-card",
        onClick && "transition-all hover:-translate-y-0.5 hover:shadow-lift",
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="text-sm text-muted-foreground">{label}</div>
        <div className={cn("flex size-9 items-center justify-center rounded-xl", TONES[tone])}>
          <Icon className="size-4.5" />
        </div>
      </div>
      <div className="mt-2 font-mono text-2xl font-semibold whitespace-nowrap text-card-foreground tabular">
        {value}
      </div>
      <div className="mt-1 flex items-center gap-2 text-xs">
        {trend != null && (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.5 font-semibold tabular",
              trend >= 0 ? "bg-success-soft text-success" : "bg-destructive-soft text-destructive",
            )}
            dir="ltr"
          >
            {trend >= 0 ? "▲" : "▼"} {Math.abs(trend).toFixed(1)}%
          </span>
        )}
        {hint && <span className="text-muted-foreground">{hint}</span>}
      </div>
      {footer}
    </Comp>
  );
}
