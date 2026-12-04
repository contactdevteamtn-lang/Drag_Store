import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Product } from "@/lib/types";
import { api } from "@/lib/api";
import { qk, useMovements } from "@/hooks/useStoreData";
import { useFormat } from "@/hooks/useFormat";
import { cn } from "@/lib/utils";
import { Field } from "./ProductFormDialog";

export function StockAdjustDialog({
  product,
  onOpenChange,
}: {
  product: Product | null;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, productName, dateTime } = useFormat();
  const queryClient = useQueryClient();
  const [type, setType] = useState<"restock" | "adjustment">("restock");
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const productId = product?.id;
  const movements = useMovements(productId);

  useEffect(() => {
    setType("restock");
    setQty("");
    setNote("");
  }, [productId]);

  if (!product) return null;
  const n = Number(qty) || 0;
  const next = Math.max(0, type === "restock" ? product.stock + n : n);

  const submit = async () => {
    try {
      await api.products.adjustStock(product.id, {
        type,
        qty: Math.max(0, Math.floor(n)),
        note: note.trim(),
      });
      void queryClient.invalidateQueries({ queryKey: qk.products });
      toast.success(t("products.adjusted"));
      onOpenChange(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("products.adjust")}</DialogTitle>
          <DialogDescription>
            {productName(product)} · {t("pos.stock", { count: product.stock })}
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-2">
          {(["restock", "adjustment"] as const).map((k) => (
            <button
              key={k}
              onClick={() => setType(k)}
              className={cn(
                "rounded-xl border-2 p-3 text-sm font-semibold",
                type === k
                  ? "border-primary bg-primary-soft text-primary"
                  : "border-border hover:bg-muted",
              )}
            >
              {k === "restock" ? t("products.restock") : t("products.correction")}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label={type === "restock" ? t("products.qty") : t("products.newStock")}>
            <Input
              type="number"
              min={0}
              autoFocus
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="font-mono"
            />
          </Field>
          <Field label={t("products.newStock")}>
            <div className="flex h-9 items-center rounded-md bg-muted px-3 font-mono font-semibold">
              {next}
            </div>
          </Field>
          <Field label={t("products.note")} className="col-span-2">
            <Input
              value={note}
              maxLength={80}
              onChange={(e) => setNote(e.target.value)}
              placeholder="BL-2026…"
            />
          </Field>
        </div>
        <div>
          <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
            {t("products.history")}
          </div>
          <ul className="max-h-40 divide-y overflow-y-auto rounded-xl border text-xs scrollbar-thin">
            {movements.slice(0, 12).map((m) => (
              <li key={m.id} className="flex items-center justify-between gap-2 px-3 py-1.5">
                <span className="text-muted-foreground tabular">{dateTime(m.date)}</span>
                <span className="flex-1 truncate">
                  {t(`movements.${m.type}`)} · {m.reference}
                </span>
                <span
                  className={cn(
                    "font-mono font-semibold",
                    m.qty < 0 ? "text-destructive" : "text-success",
                  )}
                >
                  {m.qty > 0 ? `+${m.qty}` : m.qty}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button variant="brand" disabled={qty === ""} onClick={() => void submit()}>
            {t("common.save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
