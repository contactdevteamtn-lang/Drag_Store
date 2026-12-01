import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { Sale, StoreSettings } from "@/lib/types";
import { useSale, useSettings } from "@/hooks/useStoreData";
import { usePrint } from "@/store/print";
import { useFormat } from "@/hooks/useFormat";

/** Renders the queued document into a body-level print root and opens the native print dialog. */
export function PrintHost() {
  const job = usePrint((s) => s.job);
  const done = usePrint((s) => s.done);
  const sale = useSale(job?.saleId ?? null);
  const settings = useSettings();
  const ready = Boolean(job && sale && settings);
  const printedNonce = useRef<number | null>(null);

  useEffect(() => {
    if (!ready || !job || printedNonce.current === job.nonce) return;
    const nonce = job.nonce;
    const timer = setTimeout(() => {
      if (printedNonce.current === nonce) return;
      printedNonce.current = nonce;
      window.print();
      done();
    }, 80);
    return () => clearTimeout(timer);
  }, [ready, job, done]);

  if (!job || !sale || !settings) return null;
  return createPortal(
    <div className="print-root">
      <style>
        {job.kind === "ticket"
          ? "@page { size: 80mm auto; margin: 0; }"
          : "@page { size: A4; margin: 12mm; }"}
      </style>
      {job.kind === "ticket" ? (
        <Ticket80 sale={sale} settings={settings} />
      ) : (
        <InvoiceA4 sale={sale} settings={settings} />
      )}
    </div>,
    document.body,
  );
}

export function Ticket80({ sale, settings }: { sale: Sale; settings: StoreSettings }) {
  const { t, money, dateTime, productName, lang } = useFormat();
  return (
    <div className="print-doc print-ticket" dir={lang === "ar" ? "rtl" : "ltr"}>
      <div style={{ textAlign: "center" }}>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{settings.name}</div>
        <div>{settings.address}</div>
        <div>
          {settings.city} · {t("print.tel")} {settings.phone}
        </div>
        <div>
          {t("print.taxId")} : {settings.taxId}
        </div>
        <div>
          {t("print.rc")} : {settings.tradeRegister}
        </div>
      </div>
      <hr />
      <div style={{ textAlign: "center", fontWeight: 700 }}>{t("print.ticket")}</div>
      <div style={{ display: "flex", justifyContent: "space-between" }}>
        <span>{sale.number}</span>
        <span>{dateTime(sale.date)}</span>
      </div>
      <div>
        {t("print.seller")} : {sale.userName}
      </div>
      {sale.customerName && (
        <div>
          {t("customers.customer")} : {sale.customerName}
        </div>
      )}
      {sale.status === "cancelled" && (
        <div style={{ textAlign: "center", fontWeight: 700 }}>*** {t("print.cancelled")} ***</div>
      )}
      <hr />
      {sale.lines.map((l) => (
        <div key={l.productId} style={{ marginBottom: 3 }}>
          <div>{productName(l)}</div>
          <div style={{ display: "flex", justifyContent: "space-between" }}>
            <span>
              {l.qty} x {money(l.unitPrice, false)}
              {l.discountPct > 0 ? ` -${l.discountPct}%` : ""} ({l.vatRate}%)
            </span>
            <span>{money(l.total, false)}</span>
          </div>
        </div>
      ))}
      <hr />
      <Row label={t("pos.subtotalHT")} value={money(sale.totalHT)} />
      {sale.vatBreakdown.map((v) => (
        <Row key={v.rate} label={`${t("pos.vat")} ${v.rate}%`} value={money(v.amount)} />
      ))}
      {sale.discountTotal > 0 && (
        <Row label={t("pos.discount")} value={`-${money(sale.discountTotal)}`} />
      )}
      {sale.timbre > 0 && <Row label={t("pos.timbre")} value={money(sale.timbre)} />}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          fontSize: 15,
          fontWeight: 700,
          marginTop: 4,
        }}
      >
        <span>{t("pos.totalTTC")}</span>
        <span>{money(sale.totalTTC)}</span>
      </div>
      <hr />
      {sale.paymentMethod === "cash" ? (
        <>
          <Row label={t("print.cashReceived")} value={money(sale.cashReceived)} />
          <Row label={t("print.change")} value={money(sale.change)} />
        </>
      ) : sale.paymentMethod === "credit" ? (
        <>
          <Row label={t("payment.advance")} value={money(sale.cashReceived)} />
          <Row label={t("print.onAccount")} value={money(sale.creditAmount)} />
        </>
      ) : (
        <Row label={t("print.paidBy")} value={t("payment.card")} />
      )}
      <hr />
      <div style={{ textAlign: "center" }}>{settings.ticketFooter}</div>
      <div style={{ textAlign: "center", marginTop: 4, letterSpacing: 2 }}>{sale.number}</div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between" }}>
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}

export function InvoiceA4({ sale, settings }: { sale: Sale; settings: StoreSettings }) {
  const { t, money, dateTime, productName, lang } = useFormat();
  return (
    <div
      className="print-doc print-a4"
      dir={lang === "ar" ? "rtl" : "ltr"}
      style={{ position: "relative" }}
    >
      {sale.status === "cancelled" && <div className="print-watermark">{t("print.cancelled")}</div>}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          gap: 24,
          borderBottom: "3px solid black",
          paddingBottom: 12,
        }}
      >
        <div>
          <div style={{ fontSize: 22, fontWeight: 800 }}>{settings.name}</div>
          <div>{settings.address}</div>
          <div>{settings.city}</div>
          <div>
            {t("print.tel")} : {settings.phone} · {settings.email}
          </div>
          <div>
            {t("print.taxId")} : {settings.taxId} · {t("print.rc")} : {settings.tradeRegister}
          </div>
        </div>
        <div style={{ textAlign: "end" }}>
          <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 2 }}>
            {t("print.invoice")}
          </div>
          <div style={{ fontSize: 14, fontWeight: 600 }}>{sale.number}</div>
          <div>{dateTime(sale.date)}</div>
          <div>
            {t("print.seller")} : {sale.userName}
          </div>
        </div>
      </div>
      <div style={{ margin: "14px 0" }}>
        {sale.customerName
          ? `${t("customers.customer")} : ${sale.customerName}`
          : t("print.customer")}
      </div>
      <table>
        <thead>
          <tr>
            <th>{t("invoices.designation")}</th>
            <th>{t("products.barcode")}</th>
            <th className="num">{t("dashboard.qty")}</th>
            <th className="num">{t("invoices.unitPrice")}</th>
            <th className="num">{t("pos.discount")}</th>
            <th className="num">{t("invoices.rate")}</th>
            <th className="num">{t("invoices.lineTotal")}</th>
          </tr>
        </thead>
        <tbody>
          {sale.lines.map((l) => (
            <tr key={l.productId}>
              <td>{productName(l)}</td>
              <td style={{ fontFamily: "var(--font-mono)" }}>{l.barcode}</td>
              <td className="num">{l.qty}</td>
              <td className="num">{money(l.unitPrice, false)}</td>
              <td className="num">{l.discountPct > 0 ? `${l.discountPct}%` : "—"}</td>
              <td className="num">{l.vatRate}%</td>
              <td className="num">{money(l.total, false)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 24, marginTop: 18 }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, marginBottom: 6 }}>{t("invoices.vatRecap")}</div>
          <table>
            <thead>
              <tr>
                <th>{t("invoices.rate")}</th>
                <th className="num">{t("invoices.base")}</th>
                <th className="num">{t("invoices.amount")}</th>
              </tr>
            </thead>
            <tbody>
              {sale.vatBreakdown.map((v) => (
                <tr key={v.rate}>
                  <td>{v.rate}%</td>
                  <td className="num">{money(v.base, false)}</td>
                  <td className="num">{money(v.amount, false)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div style={{ width: "42%" }}>
          <table>
            <tbody>
              <tr>
                <td>{t("pos.subtotalHT")}</td>
                <td className="num">{money(sale.totalHT)}</td>
              </tr>
              <tr>
                <td>{t("pos.vat")}</td>
                <td className="num">{money(sale.totalVAT)}</td>
              </tr>
              {sale.discountTotal > 0 && (
                <tr>
                  <td>{t("pos.discount")}</td>
                  <td className="num">-{money(sale.discountTotal)}</td>
                </tr>
              )}
              <tr>
                <td>{t("pos.timbre")}</td>
                <td className="num">{money(sale.timbre)}</td>
              </tr>
              <tr>
                <td style={{ fontWeight: 800, fontSize: 15 }}>{t("pos.totalTTC")}</td>
                <td className="num" style={{ fontWeight: 800, fontSize: 15 }}>
                  {money(sale.totalTTC)}
                </td>
              </tr>
              <tr>
                <td>{t("print.paidBy")}</td>
                <td className="num">{t(`payment.${sale.paymentMethod}`)}</td>
              </tr>
              {sale.paymentMethod === "credit" && (
                <>
                  <tr>
                    <td>{t("payment.advance")}</td>
                    <td className="num">{money(sale.cashReceived)}</td>
                  </tr>
                  <tr>
                    <td style={{ fontWeight: 700 }}>{t("print.onAccount")}</td>
                    <td className="num" style={{ fontWeight: 700 }}>
                      {money(sale.creditAmount)}
                    </td>
                  </tr>
                </>
              )}
            </tbody>
          </table>
        </div>
      </div>
      <p style={{ marginTop: 20, fontStyle: "italic" }}>
        {t("print.legal", { amount: money(sale.totalTTC) })}
      </p>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 30 }}>
        <div
          style={{ width: 220, height: 90, border: "1px dashed black", padding: 8, fontSize: 11 }}
        >
          {t("print.signature")}
        </div>
      </div>
      <div
        style={{
          marginTop: 30,
          borderTop: "1px solid black",
          paddingTop: 8,
          fontSize: 10,
          textAlign: "center",
        }}
      >
        {settings.name} · {t("print.taxId")} {settings.taxId} · {t("print.rc")}{" "}
        {settings.tradeRegister} · {settings.ticketFooter}
      </div>
    </div>
  );
}
