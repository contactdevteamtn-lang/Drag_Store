import { create } from "zustand";

export type PrintKind = "ticket" | "a4";

interface PrintState {
  job: { kind: PrintKind; saleId: number; nonce: number } | null;
  print: (kind: PrintKind, saleId: number) => void;
  done: () => void;
}

export const usePrint = create<PrintState>()((set) => ({
  job: null,
  print: (kind, saleId) => set({ job: { kind, saleId, nonce: Date.now() } }),
  done: () => set({ job: null }),
}));
