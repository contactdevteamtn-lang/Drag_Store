import { create } from "zustand";
import type { Millimes, Product, VatRate } from "@/lib/types";

export interface CartLine {
  productId: number;
  barcode: string;
  name: string;
  nameAr: string;
  categoryId: string;
  unitPrice: Millimes;
  purchasePrice: Millimes;
  vatRate: VatRate;
  qty: number;
  discountPct: number;
  stock: number;
}

export type AddResult = "added" | "out_of_stock" | "max_reached";

interface CartState {
  lines: CartLine[];
  globalDiscountPct: number;
  add: (product: Product) => AddResult;
  setQty: (productId: number, qty: number) => void;
  setDiscount: (productId: number, pct: number) => void;
  remove: (productId: number) => void;
  setGlobalDiscount: (pct: number) => void;
  clear: () => void;
}

const clampPct = (p: number) => Math.min(100, Math.max(0, Number.isFinite(p) ? p : 0));

export const useCart = create<CartState>()((set, get) => ({
  lines: [],
  globalDiscountPct: 0,
  add: (product) => {
    if (product.id == null) return "out_of_stock";
    if (product.stock <= 0) return "out_of_stock";
    const existing = get().lines.find((l) => l.productId === product.id);
    if (existing) {
      if (existing.qty >= product.stock) return "max_reached";
      set((s) => ({
        lines: s.lines.map((l) =>
          l.productId === product.id ? { ...l, qty: l.qty + 1, stock: product.stock } : l,
        ),
      }));
      return "added";
    }
    const line: CartLine = {
      productId: product.id,
      barcode: product.barcode,
      name: product.name,
      nameAr: product.nameAr,
      categoryId: product.categoryId,
      unitPrice: product.salePrice,
      purchasePrice: product.purchasePrice,
      vatRate: product.vatRate,
      qty: 1,
      discountPct: 0,
      stock: product.stock,
    };
    set((s) => ({ lines: [line, ...s.lines] }));
    return "added";
  },
  setQty: (productId, qty) =>
    set((s) => ({
      lines: s.lines
        .map((l) =>
          l.productId === productId
            ? { ...l, qty: Math.min(l.stock, Math.max(0, Math.floor(qty))) }
            : l,
        )
        .filter((l) => l.qty > 0),
    })),
  setDiscount: (productId, pct) =>
    set((s) => ({
      lines: s.lines.map((l) =>
        l.productId === productId ? { ...l, discountPct: clampPct(pct) } : l,
      ),
    })),
  remove: (productId) => set((s) => ({ lines: s.lines.filter((l) => l.productId !== productId) })),
  setGlobalDiscount: (pct) => set({ globalDiscountPct: clampPct(pct) }),
  clear: () => set({ lines: [], globalDiscountPct: 0 }),
}));
