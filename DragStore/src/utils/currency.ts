import type { Millimes } from "@/lib/types";

export type Lang = "fr" | "ar";

/** 1250 -> "1,250 DT" (fr) / "1,250 د.ت" (ar). Thousands separated by a narrow space. */
export function formatTND(value: Millimes, lang: Lang = "fr", withSymbol = true): string {
  const rounded = Math.round(value);
  const negative = rounded < 0;
  const abs = Math.abs(rounded);
  const dinars = Math.floor(abs / 1000)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, "\u202F");
  const millimes = (abs % 1000).toString().padStart(3, "0");
  const amount = `${negative ? "-" : ""}${dinars},${millimes}`;
  if (!withSymbol) return amount;
  return `${amount} ${lang === "ar" ? "د.ت" : "DT"}`;
}

/** "1,5" -> 1500, "1.250" -> 1250, "12" -> 12000. Invalid input -> 0. */
export function parseTND(input: string | number): Millimes {
  if (typeof input === "number") return Number.isFinite(input) ? Math.round(input * 1000) : 0;
  const cleaned = input
    .replace(/[\s\u202F]/g, "")
    .replace(/(DT|د\.ت)/g, "")
    .replace(",", ".");
  const n = Number.parseFloat(cleaned);
  return Number.isFinite(n) ? Math.round(n * 1000) : 0;
}

/** Millimes -> editable string "1,250". */
export function toInputTND(value: Millimes): string {
  return formatTND(value, "fr", false).replace(/\u202F/g, "");
}

export function dinars(n: number): Millimes {
  return Math.round(n * 1000);
}
