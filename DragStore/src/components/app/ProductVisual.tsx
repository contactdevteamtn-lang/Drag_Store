import {
  Baby,
  Bath,
  Brush,
  Bug,
  Cookie,
  CupSoda,
  Milk,
  Package,
  PaintRoller,
  Scroll,
  Sparkles,
  SprayCan,
  WashingMachine,
  Wheat,
  type LucideIcon,
} from "lucide-react";
import type { Category, CategoryIcon } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<CategoryIcon, LucideIcon> = {
  washing: WashingMachine,
  bath: Bath,
  brush: Brush,
  paint: PaintRoller,
  bug: Bug,
  paper: Scroll,
  wheat: Wheat,
  soda: CupSoda,
  milk: Milk,
  cookie: Cookie,
  sparkles: Sparkles,
  spray: SprayCan,
  baby: Baby,
};

interface Props {
  name: string;
  format: string;
  image?: string | undefined;
  category: Category | undefined;
  size?: "xs" | "sm" | "md" | "lg";
  className?: string;
}

const SIZES = {
  xs: "size-9",
  sm: "size-12",
  md: "block w-full h-auto aspect-square",
  lg: "size-28",
} as const;

/**
 * Product picture: the uploaded image when present, otherwise a generated SVG
 * "pastille" coloured by category with its icon and the pack format.
 */
export function ProductVisual({ name, format, image, category, size = "md", className }: Props) {
  if (image) {
    return (
      <img
        src={image}
        alt={name}
        className={cn(SIZES[size], "rounded-xl bg-muted object-cover", className)}
        loading="lazy"
      />
    );
  }
  const hue = category?.hue ?? 250;
  const Icon = category ? ICONS[category.icon] : Package;
  const id = `g-${hue}-${size}`;
  const showText = size === "md" || size === "lg";
  return (
    <svg
      viewBox="0 0 120 120"
      role="img"
      aria-label={name}
      className={cn(SIZES[size], "rounded-xl", className)}
    >
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`oklch(0.9 0.07 ${hue})`} />
          <stop offset="1" stopColor={`oklch(0.78 0.11 ${hue})`} />
        </linearGradient>
      </defs>
      <rect width="120" height="120" rx="18" fill={`url(#${id})`} />
      <circle cx="96" cy="22" r="34" fill={`oklch(0.97 0.03 ${hue} / 0.45)`} />
      <circle
        cx="60"
        cy={showText ? 52 : 60}
        r={showText ? 30 : 38}
        fill={`oklch(0.99 0.01 ${hue})`}
      />
      <foreignObject
        x={showText ? 42 : 36}
        y={showText ? 34 : 36}
        width={showText ? 36 : 48}
        height={showText ? 36 : 48}
      >
        <Icon
          style={{ width: "100%", height: "100%", color: `oklch(0.45 0.14 ${hue})` }}
          strokeWidth={1.75}
        />
      </foreignObject>
      {showText && (
        <>
          <rect x="22" y="92" width="76" height="18" rx="9" fill={`oklch(0.35 0.1 ${hue})`} />
          <text
            x="60"
            y="105"
            textAnchor="middle"
            direction="ltr"
            unicodeBidi="embed"
            fontSize="11"
            fontWeight="600"
            fontFamily="IBM Plex Mono, monospace"
            fill={`oklch(0.98 0.01 ${hue})`}
          >
            {format.length > 11 ? `${format.slice(0, 10)}…` : format}
          </text>
        </>
      )}
    </svg>
  );
}
