import { useState } from "react";
import { Ban, FileText, ReceiptText } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/app/ConfirmDialog";
import type { Sale } from "@/lib/types";
import { useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { qk } from "@/hooks/useStoreData";
import { useFormat } from "@/hooks/useFormat";
import { usePrint } from "@/store/print";
import { useIsAdmin } from "@/store/session";

export function InvoiceDetailDialog({
  sale,
  onOpenChange,
}: {
  sale: Sale | null;
  onOpenChange: (o: boolean) => void;
}) {
  const { t, money, dateTime, productName } = useFormat();
  const print = usePrint((s) => s.print);
  const isAdmin = useIsAdmin();
  const queryClient = useQueryClient();
  const [confirm, setConfirm] = useState(false);
  const [reason, setReason] = useState("");

  if (!sale) return null;
  const cancelled = sale.status === "cancelled";

  return (
    <>
      <Dialog open onOpenChange={onOpenChange}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle className="flex flex-wrap items-center gap-3">
              <span className="font-mono">{sale.number}</span>
              <Badge variant={cancelled ? "danger" : "success"}>
                {cancelled ? t("invoices.cancelled") : t("invoices.paid")}
              </Badge>
            </DialogTitle>
            <DialogDescription>
              {dateTime(sale.date)} · {t("invoices.seller")} : {sale.userName} ·{" "}
              {t(`payment.${sale.paymentMethod}`)}
              {sale.customerName ? ` · ${t("customers.customer")} : ${sale.customerName}` : ""}
            </DialogDescription>
          </DialogHeader>
          {cancelled && (
            <div className="rounded-xl bg-destructive-soft p-3 text-sm text-destructive">
              {t("invoices.cancelledBy", {
                name: sale.cancelledBy ?? "—",
                reason: sale.cancelReason ?? "—",
              })}
              {sale.cancelledAt ? ` · ${dateTime(sale.cancelledAt)}` : ""}
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-sm">
              <thead className="bg-muted/60 text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-start">{t("invoices.designation")}</th>
                  <th className="px-3 py-2 text-end">{t("dashboard.qty")}</th>
                  <th className="px-3 py-2 text-end">{t("invoices.unitPrice")}</th>
                  <th className="px-3 py-2 text-end">{t("pos.discount")}</th>
                  <th className="px-3 py-2 text-end">{t("invoices.rate")}</th>
                  <th className="px-3 py-2 text-end">{t("invoices.lineTotal")}</th>
                </tr>
              </thead>
              <tbody>
                {sale.lines.map((l) => (
                  <tr key={l.productId} className="border-t">
                    <td className="px-3 py-2">
                      <div className="font-medium">{productName(l)}</div>
                      <div className="font-mono text-xs text-muted-foreground">{l.barcode}</div>
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular">{l.qty}</td>
                    <td className="px-3 py-2 text-end font-mono tabular">{money(l.unitPrice)}</td>
                    <td className="px-3 py-2 text-end font-mono tabular">
                      {l.discountPct ? `${l.discountPct}%` : "—"}
                    </td>
                    <td className="px-3 py-2 text-end font-mono tabular">{l.vatRate}%</td>
                    <td className="px-3 py-2 text-end font-mono font-semibold tabular">
                      {money(l.total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-xl border p-3">
              <div className="mb-2 text-xs font-semibold uppercase text-muted-foreground">
                {t("invoices.vatRecap")}
              </div>
              <table className="w-full text-sm">
                <thead className="text-xs text-muted-foreground">
                  <tr>
                    <th className="text-start">{t("invoices.rate")}</th>
                    <th className="text-end">{t("invoices.base")}</th>
                    <th className="text-end">{t("invoices.amount")}</th>
                  </tr>
                </thead>
                <tbody className="font-mono tabular">
                  {sale.vatBreakdown.map((v) => (
                    <tr key={v.rate}>
                      <td>{v.rate}%</td>
                      <td className="text-end">{money(v.base)}</td>
                      <td className="text-end">{money(v.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="space-y-1.5 rounded-xl bg-muted/60 p-3 text-sm">
              <Line label={t("pos.subtotalHT")} value={money(sale.totalHT)} />
              <Line label={t("pos.vat")} value={money(sale.totalVAT)} />
              {sale.discountTotal > 0 && (
                <Line label={t("pos.discount")} value={`-${money(sale.discountTotal)}`} />
              )}
              <Line label={t("pos.timbre")} value={money(sale.timbre)} />
              <div className="flex justify-between border-t pt-2 text-base font-bold">
                <span>{t("pos.totalTTC")}</span>
                <span className="font-mono tabular">{money(sale.totalTTC)}</span>
              </div>
              {sale.paymentMethod === "cash" && (
                <>
                  <Line label={t("print.cashReceived")} value={money(sale.cashReceived)} />
                  <Line label={t("print.change")} value={money(sale.change)} />
                </>
              )}
              {sale.paymentMethod === "credit" && (
                <>
                  <Line label={t("payment.advance")} value={money(sale.cashReceived)} />
                  <Line label={t("payment.creditAmount")} value={money(sale.creditAmount)} />
                </>
              )}
            </div>
          </div>
          <div className="flex flex-wrap justify-end gap-2">
            {isAdmin && !cancelled && (
              <Button
                variant="destructive-soft"
                className="me-auto"
                onClick={() => setConfirm(true)}
              >
                <Ban /> {t("invoices.cancel")}
              </Button>
            )}
            <Button variant="outline" onClick={() => print("ticket", sale.id)}>
              <ReceiptText /> {t("payment.printTicket80")}
            </Button>
            <Button variant="brand" onClick={() => print("a4", sale.id)}>
              <FileText /> {t("payment.printA4")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t("invoices.cancel")}
        description={t("invoices.cancelConfirm", { number: sale.number })}
        onConfirm={async () => {
          try {
            const updated = await api.sales.cancel(sale.id, reason.trim() || "—");
            queryClient.setQueryData(qk.sale(sale.id), updated);
            void queryClient.invalidateQueries({ queryKey: qk.sales });
            void queryClient.invalidateQueries({ queryKey: qk.products });
            void queryClient.invalidateQueries({ queryKey: qk.customers });
            void queryClient.invalidateQueries({ queryKey: qk.alerts });
            toast.success(t("invoices.cancelledToast"));
          } catch (e) {
            toast.error(e instanceof Error ? e.message : String(e));
          }
          setReason("");
        }}
      >
        <Input
          placeholder={t("invoices.reason")}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
        />
      </ConfirmDialog>
    </>
  );
}

function Line({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono tabular">{value}</span>
    </div>
  );
}
