/**
 * User appearance: light / dark / system theme, colour palette and corner radius.
 * Colours are derived in styles.css from two hues (--brand-h, --accent-h), so a palette is just
 * a pair of hues and the "custom" palette lets the user pick both freely.
 */
export type ThemeMode = "light" | "dark" | "system";
export type RadiusChoice = "sm" | "md" | "lg";

export interface Palette {
  id: string;
  name: { fr: string; ar: string };
  brand: number;
  accent: number;
}

export const PALETTES: Palette[] = [
  { id: "mediterranee", name: { fr: "Méditerranée", ar: "المتوسط" }, brand: 258, accent: 72 },
  { id: "emeraude", name: { fr: "Émeraude", ar: "زمردي" }, brand: 162, accent: 80 },
  { id: "olivier", name: { fr: "Olivier", ar: "زيتوني" }, brand: 128, accent: 60 },
  { id: "turquoise", name: { fr: "Turquoise", ar: "فيروزي" }, brand: 205, accent: 35 },
  { id: "indigo", name: { fr: "Indigo", ar: "نيلي" }, brand: 282, accent: 340 },
  { id: "prune", name: { fr: "Prune", ar: "برقوقي" }, brand: 330, accent: 85 },
  { id: "terracotta", name: { fr: "Terre cuite", ar: "طيني" }, brand: 40, accent: 95 },
  { id: "ardoise", name: { fr: "Ardoise", ar: "رمادي أزرق" }, brand: 235, accent: 150 },
];

export const RADII: Record<RadiusChoice, string> = { sm: "0.4rem", md: "0.75rem", lg: "1.1rem" };

export interface AppearanceState {
  theme: ThemeMode;
  palette: string; // a PALETTES id or "custom"
  brandHue: number;
  accentHue: number;
  radius: RadiusChoice;
}

export function resolveHues(a: Pick<AppearanceState, "palette" | "brandHue" | "accentHue">) {
  const preset = PALETTES.find((p) => p.id === a.palette);
  return preset
    ? { brand: preset.brand, accent: preset.accent }
    : { brand: a.brandHue, accent: a.accentHue };
}

const systemDark = () =>
  typeof window !== "undefined" &&
  typeof window.matchMedia === "function" &&
  window.matchMedia("(prefers-color-scheme: dark)").matches;

export function resolveTheme(mode: ThemeMode): "light" | "dark" {
  return mode === "system" ? (systemDark() ? "dark" : "light") : mode;
}

/** Applies the appearance to <html>: dark class, hue variables, radius and browser theme-color. */
export function applyAppearance(a: AppearanceState) {
  const root = document.documentElement;
  const dark = resolveTheme(a.theme) === "dark";
  const { brand, accent } = resolveHues(a);
  root.classList.toggle("dark", dark);
  root.style.colorScheme = dark ? "dark" : "light";
  root.style.setProperty("--brand-h", String(brand));
  root.style.setProperty("--accent-h", String(accent));
  root.style.setProperty("--radius", RADII[a.radius] ?? RADII.md);
  const meta = document.querySelector('meta[name="theme-color"]');
  meta?.setAttribute("content", `oklch(${dark ? 0.2 : 0.38} 0.1 ${brand})`);
}
