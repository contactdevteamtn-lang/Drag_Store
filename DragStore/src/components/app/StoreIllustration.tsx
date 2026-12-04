import { cn } from "@/lib/utils";

/**
 * Default login backdrop: a gradient in the theme colours (follows the palette the user picked)
 * with soft light and a fine dot grid — no picture. Admins can set a shop photo in Settings.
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
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.12)_1px,transparent_0)] [background-size:22px_22px]" />
    </div>
  );
}
