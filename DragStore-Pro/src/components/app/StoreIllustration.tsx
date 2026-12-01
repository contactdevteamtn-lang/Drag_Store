import loginArt from "@/assets/login-droguerie.svg";
import { cn } from "@/lib/utils";

/**
 * Default login-screen picture: a sunny Tunisian droguerie (blue door, zellige floor, wooden
 * shelves of detergents, javel, sprays, paint, buckets and brooms, counter with till and scanner).
 * Bundled with the app (no download). Admins can replace it in Settings → Login picture.
 */
export function StoreIllustration({ className }: { className?: string }) {
  return (
    <img
      src={loginArt}
      alt=""
      aria-hidden
      draggable={false}
      className={cn("object-cover object-[50%_25%]", className)}
    />
  );
}
