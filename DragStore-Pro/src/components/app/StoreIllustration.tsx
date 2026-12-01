import {
  Droplets,
  PaintBucket,
  PaintRoller,
  Paintbrush,
  ScanBarcode,
  ShoppingBasket,
  Sparkles,
  SprayCan,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

/** Faint droguerie icons floating on the backdrop: [icon, left %, top %, size px, rotation°]. */
const ICONS: [LucideIcon, number, number, number, number][] = [
  [SprayCan, 8, 12, 64, -14],
  [PaintBucket, 82, 8, 72, 10],
  [Droplets, 18, 72, 56, 8],
  [PaintRoller, 72, 64, 80, -18],
  [Sparkles, 46, 6, 44, 0],
  [ShoppingBasket, 90, 40, 60, 6],
  [Paintbrush, 4, 44, 52, 24],
  [ScanBarcode, 40, 86, 58, -6],
  [SprayCan, 62, 30, 40, 16],
  [Droplets, 30, 34, 34, -10],
];

/**
 * Default login backdrop: a gradient in the theme colours (follows the palette the user picked),
 * soft light blobs and faint droguerie icons. Admins can replace it with a shop photo in Settings.
 */
export function StoreIllustration({ className }: { className?: string }) {
  return (
    <div
      aria-hidden
      className={cn(
        "overflow-hidden bg-gradient-to-br from-primary via-primary to-sidebar",
        className,
      )}
    >
      <div className="absolute -start-24 -top-24 size-[28rem] rounded-full bg-primary-foreground/20 blur-3xl" />
      <div className="absolute -bottom-32 -end-20 size-[32rem] rounded-full bg-sidebar/70 blur-3xl" />
      <div className="absolute start-1/3 top-1/2 size-72 rounded-full bg-primary-foreground/10 blur-3xl" />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.12)_1px,transparent_0)] [background-size:22px_22px]" />
      {ICONS.map(([Icon, x, y, s, r], i) => (
        <Icon
          key={i}
          className="absolute text-primary-foreground/[0.13]"
          strokeWidth={1.5}
          style={{ left: `${x}%`, top: `${y}%`, width: s, height: s, rotate: `${r}deg` }}
        />
      ))}
    </div>
  );
}
