"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  FileText,
  Loader2,
  RefreshCw,
  Wallet,
  X,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { formatTRY } from "@/types/domain";

interface PendingInvoice {
  id: string;
  orderNo: string;
  customerPrice: number;
  createdAt: string;
  inquiryCode: string;
  supplierName: string;
}

interface IssuedInvoice {
  id: string;
  orderNo: string;
  invoiceNo: string;
  /** Entegratör yapılandırılmadan kesilen TASLAK fatura (GİB'e iletilmedi) */
  isSandbox?: boolean;
  issuedAt?: string | null;
  customerPrice: number;
  createdAt: string;
}

function SandboxBadge() {
  return (
    <span
      title="Entegratör yapılandırılmadı: fatura yalnızca TASLAK olarak kaydedildi, GİB'e iletilmedi."
      className="ml-2 inline-flex items-center rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-800 align-middle"
    >
      Sandbox / Taslak
    </span>
  );
}

interface InvoiceData {
  invoices: { pending: PendingInvoice[]; issued: IssuedInvoice[] };
  totals: { pendingInvoiceCount: number };
}

type Feedback = { type: "success" | "error" | "warning"; text: string };

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

export default function EInvoicePage() {
  const [data, setData] = useState<InvoiceData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [invoiceBusyId, setInvoiceBusyId] = useState<string | null>(null);

  const load = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/accounting", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "E-fatura verileri yüklenemedi.");
        return;
      }
      setData({ invoices: json.invoices, totals: json.totals });
    } catch {
      setError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const pendingInvoices = data?.invoices.pending ?? [];
  const issuedInvoices = data?.invoices.issued ?? [];
  const pendingTotal = pendingInvoices.reduce(
    (sum, order) => sum + order.customerPrice,
    0
  );

  async function handleIssueInvoice(order: PendingInvoice) {
    setInvoiceBusyId(order.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/invoice`, {
        method: "POST",
      });
      const json: {
        invoice?: { invoiceNo?: string; isSandbox?: boolean; warning?: string | null };
        error?: string;
      } = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "E-fatura kesilemedi.",
        });
        return;
      }
      if (json.invoice?.isSandbox) {
        setFeedback({
          type: "warning",
          text: `${order.orderNo} için SANDBOX/TASLAK fatura oluşturuldu: ${
            json.invoice.invoiceNo ?? "-"
          }. ${json.invoice.warning ?? "GİB'e iletilmedi."}`,
        });
      } else {
        setFeedback({
          type: "success",
          text: `${order.orderNo} için e-fatura kesildi: ${
            json.invoice?.invoiceNo ?? "-"
          }`,
        });
      }
      await load(true);
    } catch {
      setFeedback({
        type: "error",
        text: "Sunucu ile bağlantı kurulamadı.",
      });
    } finally {
      setInvoiceBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/muhasebe" label="Muhasebe Özeti" />
        <AdminBreadcrumb
          items={[
            { label: "Ön Muhasebe", href: "/admin/muhasebe" },
            { label: "E-Fatura" },
          ]}
        />
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <FileText className="w-6 h-6 text-orange-500" />
            <span>E-Fatura</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Faturası kesilmemiş siparişler için e-fatura oluşturun ve kesilen
            faturaları takip edin.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing || loading}
          aria-label="E-fatura verilerini yenile"
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 text-orange-500 ${
              refreshing ? "animate-spin" : ""
            }`}
          />
          <span>Yenile</span>
        </button>
      </div>

      {loading && !data ? (
        <div className="space-y-6" role="status">
          <span className="sr-only">E-fatura verileri yükleniyor...</span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[0, 1, 2].map((index) => (
              <div
                key={index}
                className="h-24 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none"
              />
            ))}
          </div>
          <div className="h-64 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none" />
          <div className="h-56 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none" />
        </div>
      ) : error && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <p className="text-sm font-medium text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold active:scale-[0.97] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Tekrar dene
          </button>
        </div>
      ) : (
        <>
          {feedback && (
            <div
              role={feedback.type === "error" ? "alert" : "status"}
              className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-start gap-2 ${
                feedback.type === "success"
                  ? "bg-emerald-50 text-emerald-900 border-emerald-200"
                  : feedback.type === "warning"
                    ? "bg-amber-50 text-amber-900 border-amber-200"
                    : "bg-rose-50 text-rose-900 border-rose-200"
              }`}
            >
              {feedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span className="flex-1">{feedback.text}</span>
              <button
                type="button"
                onClick={() => setFeedback(null)}
                aria-label="Bildirimi kapat"
                className="shrink-0 opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {error && data && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800 flex items-center justify-between gap-3">
              <span>{error}</span>
              <button
                type="button"
                onClick={() => void load(true)}
                disabled={refreshing}
                className="shrink-0 text-xs font-bold underline underline-offset-2 cursor-pointer disabled:opacity-50"
              >
                Tekrar dene
              </button>
            </div>
          )}

          {issuedInvoices.some((invoice) => invoice.isSandbox) && (
            <div
              role="note"
              className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-sm font-medium text-amber-900 flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                &quot;Sandbox / Taslak&quot; işaretli faturalar e-fatura entegratörü
                yapılandırılmadan oluşturuldu ve GİB&apos;e iletilmedi. Gerçek
                kesim için sunucuda EINVOICE_PROVIDER, EINVOICE_API_URL ve
                EINVOICE_API_KEY tanımlanmalıdır.
              </span>
            </div>
          )}

          {/* KPI kartları */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Bekleyen Fatura
                </p>
                <Clock className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-amber-600 mt-1">
                {data ? data.totals.pendingInvoiceCount : "—"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Faturası kesilmemiş sipariş
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Kesilen Fatura
                </p>
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1">
                {data ? issuedInvoices.length : "—"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Son 50 kayıt
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Bekleyen Sipariş Tutarı
                </p>
                <Wallet className="w-4 h-4 text-orange-500 shrink-0" />
              </div>
              <p className="text-2xl font-extrabold tabular-nums text-navy-900 mt-1">
                {data ? formatTRY(pendingTotal) : "—"}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Fatura bekleyen toplam
              </p>
            </div>
          </section>

          {/* Fatura bekleyen siparişler */}
          <section aria-labelledby="pending-invoices-title">
            <h2
              id="pending-invoices-title"
              className="text-lg font-bold text-navy-900 mb-2"
            >
              Fatura Bekleyen Siparişler
            </h2>

            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4">Sipariş No</th>
                      <th className="py-3.5 px-4">Talep Kodu</th>
                      <th className="py-3.5 px-4">Tedarikçi</th>
                      <th className="py-3.5 px-4 text-right">Tutar</th>
                      <th className="py-3.5 px-4">Tarih</th>
                      <th className="py-3.5 px-4 text-right">İşlem</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {pendingInvoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-10 text-center text-slate-500"
                        >
                          Fatura bekleyen sipariş yok.
                        </td>
                      </tr>
                    ) : (
                      pendingInvoices.map((order) => {
                        const busy = invoiceBusyId === order.id;
                        return (
                          <tr
                            key={order.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3.5 px-4 font-mono font-bold text-navy-900">
                              {order.orderNo}
                            </td>
                            <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                              {order.inquiryCode}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {order.supplierName}
                            </td>
                            <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-navy-900">
                              {formatTRY(order.customerPrice)}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                              {dateFormatter.format(new Date(order.createdAt))}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => void handleIssueInvoice(order)}
                                disabled={busy}
                                aria-label={`${order.orderNo} için e-fatura kes`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                              >
                                {busy ? (
                                  <>
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                    <span>Kesiliyor...</span>
                                  </>
                                ) : (
                                  <span>E-Fatura Kes</span>
                                )}
                              </button>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>

          {/* Kesilmiş faturalar */}
          <section aria-labelledby="issued-invoices-title">
            <h2
              id="issued-invoices-title"
              className="text-lg font-bold text-navy-900 mb-2"
            >
              Kesilmiş Faturalar
            </h2>

            <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3.5 px-4">Fatura No</th>
                      <th className="py-3.5 px-4">Sipariş No</th>
                      <th className="py-3.5 px-4 text-right">Tutar</th>
                      <th className="py-3.5 px-4">Tarih</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {issuedInvoices.length === 0 ? (
                      <tr>
                        <td
                          colSpan={4}
                          className="py-10 text-center text-slate-500"
                        >
                          Henüz e-fatura kesilmedi.
                        </td>
                      </tr>
                    ) : (
                      issuedInvoices.map((invoice) => (
                        <tr
                          key={invoice.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4 font-mono font-bold text-navy-900">
                            {invoice.invoiceNo}
                            {invoice.isSandbox && <SandboxBadge />}
                          </td>
                          <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                            {invoice.orderNo}
                          </td>
                          <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-navy-900">
                            {formatTRY(invoice.customerPrice)}
                          </td>
                          <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                            {dateFormatter.format(new Date(invoice.issuedAt ?? invoice.createdAt))}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="xl:hidden space-y-3">
              {issuedInvoices.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                  Henüz e-fatura kesilmedi.
                </div>
              ) : (
                issuedInvoices.map((invoice) => (
                  <div
                    key={invoice.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Fatura No
                        </p>
                        <p className="font-mono text-xs font-bold text-navy-900 mt-0.5 break-all">
                          {invoice.invoiceNo}
                        </p>
                        {invoice.isSandbox && (
                          <div className="mt-1 -ml-2">
                            <SandboxBadge />
                          </div>
                        )}
                      </div>
                      <p className="text-sm font-extrabold tabular-nums text-navy-900 shrink-0">
                        {formatTRY(invoice.customerPrice)}
                      </p>
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[11px] text-slate-500">
                      <span className="font-mono">{invoice.orderNo}</span>
                      <span className="whitespace-nowrap">
                        {dateFormatter.format(new Date(invoice.issuedAt ?? invoice.createdAt))}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
