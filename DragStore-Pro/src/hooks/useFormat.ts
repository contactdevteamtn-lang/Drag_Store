import { useTranslation } from "react-i18next";
import { useUi } from "@/store/ui";
import { formatTND } from "@/utils/currency";
import type { Category, Millimes } from "@/lib/types";

export function useFormat() {
  const lang = useUi((s) => s.lang);
  const { t } = useTranslation();
  const locale = lang === "ar" ? "ar-TN" : "fr-FR";
  return {
    t,
    lang,
    money: (v: Millimes, withSymbol = true) => formatTND(v, lang, withSymbol),
    date: (ts: number) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        numberingSystem: "latn",
      }).format(ts),
    dateTime: (ts: number) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        numberingSystem: "latn",
      }).format(ts),
    time: (ts: number) =>
      new Intl.DateTimeFormat(locale, {
        hour: "2-digit",
        minute: "2-digit",
        numberingSystem: "latn",
      }).format(ts),
    shortDay: (ts: number) =>
      new Intl.DateTimeFormat(locale, {
        day: "2-digit",
        month: "short",
        numberingSystem: "latn",
      }).format(ts),
    num: (n: number, digits = 0) =>
      new Intl.NumberFormat(locale, {
        maximumFractionDigits: digits,
        numberingSystem: "latn",
      }).format(n),
    productName: (p: { name: string; nameAr: string }) =>
      lang === "ar" && p.nameAr ? p.nameAr : p.name,
    categoryName: (c: Category | undefined) => (c ? (lang === "ar" ? c.nameAr : c.name) : "—"),
  };
}
