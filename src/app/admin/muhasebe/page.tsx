"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Building2,
  Calculator,
  CheckCircle2,
  FileText,
  Loader2,
  RefreshCw,
  TrendingUp,
  Wallet,
} from "lucide-react";
import { formatTRY } from "@/types/domain";
import { Sheet } from "@/components/ui/Sheet";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

type LedgerType = "CREDIT_EARNED" | "PAYOUT_PAID" | "DEDUCTION_DEFECT";
type LedgerStatus = "PENDING" | "SETTLED";
type Tab = "SUPPLIERS" | "LEDGER" | "INVOICES";

interface AccountingSupplier {
  id: string;
  companyName: string;
  city: string;
  isApproved: boolean;
  balance: number;
  totalDelivered: number;
  defectCount: number;
  user: { email: string; phone: string | null };
}

interface LedgerRow {
  id: string;
  supplierId: string;
  type: LedgerType;
  amount: number;
  status: LedgerStatus;
  description: string;
  createdAt: string;
  supplier: { companyName: string };
}

interface PendingInvoiceRow {
  id: string;
  orderNo: string;
  customerPrice: number;
  createdAt: string;
  inquiryCode: string;
  supplierName: string;
}

interface IssuedInvoiceRow {
  id: string;
  orderNo: string;
  invoiceNo: string;
  customerPrice: number;
  createdAt: string;
}

interface AccountingData {
  suppliers: AccountingSupplier[];
  ledger: LedgerRow[];
  invoices: { pending: PendingInvoiceRow[]; issued: IssuedInvoiceRow[] };
  totals: {
    payableBalance: number;
    pendingInvoiceCount: number;
    paidPayoutCount: number;
  };
  profit?: {
    orderCount: number;
    revenue: number;
    purchaseCost: number;
    shippingCost: number;
    refunded: number;
    netProfit: number;
  };
}

type Feedback = { type: "success" | "error"; text: string };

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";

const LEDGER_TYPE_LABELS: Record<LedgerType, string> = {
  CREDIT_EARNED: "Hakediş",
  PAYOUT_PAID: "Ödeme",
  DEDUCTION_DEFECT: "Arıza Kesintisi",
};

const LEDGER_STATUS_LABELS: Record<LedgerStatus, string> = {
  PENDING: "Bekliyor",
  SETTLED: "Kapandı",
};

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

const dateTimeFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
});

export default function AccountingPage() {
  const [data, setData] = useState<AccountingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>("SUPPLIERS");

  const [ledgerType, setLedgerType] = useState<"ALL" | LedgerType>("ALL");
  const [ledgerStatus, setLedgerStatus] = useState<"ALL" | LedgerStatus>("ALL");

  const [payoutSupplier, setPayoutSupplier] =
    useState<AccountingSupplier | null>(null);
  const [payoutAmount, setPayoutAmount] = useState("");
  const [payoutDescription, setPayoutDescription] = useState("");
  const [payoutError, setPayoutError] = useState<string | null>(null);
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const amountInputRef = useRef<HTMLInputElement>(null);

  const [invoiceBusyId, setInvoiceBusyId] = useState<string | null>(null);
  const [invoiceError, setInvoiceError] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch("/api/admin/accounting", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Muhasebe verileri yüklenemedi.");
        return;
      }
      setData(json as AccountingData);
      setError(null);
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

  useEffect(() => {
    if (!payoutSupplier) return;
    amountInputRef.current?.focus();
  }, [payoutSupplier]);

  const suppliers = data?.suppliers ?? [];
  const ledger = data?.ledger ?? [];
  const pendingInvoices = data?.invoices.pending ?? [];
  const issuedInvoices = data?.invoices.issued ?? [];

  const filteredLedger = useMemo(
    () =>
      ledger.filter(
        (entry) =>
          (ledgerType === "ALL" || entry.type === ledgerType) &&
          (ledgerStatus === "ALL" || entry.status === ledgerStatus)
      ),
    [ledger, ledgerType, ledgerStatus]
  );

  function openPayout(supplier: AccountingSupplier) {
    setPayoutSupplier(supplier);
    setPayoutAmount(supplier.balance > 0 ? supplier.balance.toFixed(2) : "");
    setPayoutDescription("");
    setPayoutError(null);
  }

  function closePayout() {
    if (payoutSubmitting) return;
    setPayoutSupplier(null);
    setPayoutError(null);
  }

  async function handlePayoutSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!payoutSupplier) return;

    const amount = Number(payoutAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setPayoutError("Ödeme tutarı 0'dan büyük olmalıdır.");
      return;
    }

    setPayoutSubmitting(true);
    setPayoutError(null);
    try {
      const res = await fetch(
        `/api/admin/suppliers/${payoutSupplier.id}/payout`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            amount,
            description: payoutDescription.trim() || undefined,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setPayoutError(json.error || "Hakediş ödemesi kaydedilemedi.");
        return;
      }
      setFeedback({
        type: "success",
        text: `${payoutSupplier.companyName} için ${formatTRY(json.paidAmount)} hakediş ödemesi kaydedildi.`,
      });
      setPayoutSupplier(null);
      await load(true);
    } catch {
      setPayoutError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setPayoutSubmitting(false);
    }
  }

  async function handleIssueInvoice(order: PendingInvoiceRow) {
    setInvoiceBusyId(order.id);
    setInvoiceError(null);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}/invoice`, {
        method: "POST",
      });
      const json = await res.json();
      if (!res.ok) {
        setInvoiceError(json.error || "E-fatura kesilemedi.");
        return;
      }
      setFeedback({
        type: "success",
        text: `${order.orderNo} için e-fatura kesildi: ${json.invoice?.invoiceNo ?? "-"}`,
      });
      await load(true);
    } catch {
      setInvoiceError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setInvoiceBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "Ön Muhasebe" }]} />
      </div>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Calculator className="w-6 h-6 text-orange-500" />
            <span>Muhasebe Özeti</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tedarikçi carileri, hakediş ödemeleri ve e-fatura takibi.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void load(true)}
          disabled={refreshing}
          aria-label="Muhasebe verilerini yenile"
          className="self-start sm:self-auto inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs transition-colors cursor-pointer disabled:opacity-50"
        >
          <RefreshCw
            className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`}
          />
          <span>Yenile</span>
        </button>
      </div>

      {/* Kâr / Zarar */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4">
        <div className="flex items-center justify-between gap-2">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
            Kâr / Zarar (ödemesi alınan siparişler)
          </p>
          <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
        </div>
        <p
          className={`text-3xl font-extrabold tabular-nums mt-1 ${
            data?.profit && data.profit.netProfit < 0
              ? "text-rose-600"
              : "text-emerald-600"
          }`}
        >
          {data?.profit ? formatTRY(data.profit.netProfit) : "—"}
        </p>
        {data?.profit && (
          <dl className="mt-3 grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
            {[
              ["Sipariş", String(data.profit.orderCount)],
              ["Ciro", formatTRY(data.profit.revenue)],
              ["Alış maliyeti", formatTRY(data.profit.purchaseCost)],
              ["Kargo", formatTRY(data.profit.shippingCost)],
              ["İade", formatTRY(data.profit.refunded)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt className="text-slate-500">{k}</dt>
                <dd className="font-bold tabular-nums text-navy-900">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>

      {/* KPI kartları */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ödenecek Toplam Bakiye
            </p>
            <Wallet className="w-4 h-4 text-orange-500 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-navy-900 mt-1">
            {data ? formatTRY(data.totals.payableBalance) : "—"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {suppliers.length} aktif tedarikçi
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bekleyen E-Fatura
            </p>
            <FileText className="w-4 h-4 text-orange-500 shrink-0" />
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
              Ödenmiş Hakediş
            </p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1">
            {data ? data.totals.paidPayoutCount : "—"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Tamamlanmış ödeme kaydı
          </p>
        </div>
      </section>

      {/* Sekmeler */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab("SUPPLIERS")}
          aria-pressed={activeTab === "SUPPLIERS"}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "SUPPLIERS"
              ? "bg-navy-900 text-white shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Tedarikçi Carileri ({suppliers.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("LEDGER")}
          aria-pressed={activeTab === "LEDGER"}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "LEDGER"
              ? "bg-navy-900 text-white shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <Wallet className="w-4 h-4" />
          <span>Cari Hareketler ({ledger.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("INVOICES")}
          aria-pressed={activeTab === "INVOICES"}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold transition-colors cursor-pointer ${
            activeTab === "INVOICES"
              ? "bg-navy-900 text-white shadow-xs"
              : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>E-Fatura ({pendingInvoices.length})</span>
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-start gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{feedback.text}</span>
        </div>
      )}

      {loading && !data ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Muhasebe verileri yükleniyor...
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
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </div>
          )}

          {/* TAB: Tedarikçi Carileri */}
          {activeTab === "SUPPLIERS" && (
            <div className="space-y-4">
              <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Firma</th>
                        <th className="py-3.5 px-4">Şehir</th>
                        <th className="py-3.5 px-4 text-right">Bakiye</th>
                        <th className="py-3.5 px-4 text-right">Teslimat</th>
                        <th className="py-3.5 px-4 text-right">Arıza</th>
                        <th className="py-3.5 px-4 text-right">İşlem</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {suppliers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-10 text-center text-slate-500"
                          >
                            Aktif tedarikçi bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        suppliers.map((supplier) => (
                          <tr
                            key={supplier.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3.5 px-4">
                              <p className="font-bold text-navy-900">
                                {supplier.companyName}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                                {supplier.user.phone || supplier.user.email}
                              </p>
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {supplier.city}
                            </td>
                            <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-navy-900">
                              {formatTRY(supplier.balance)}
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums text-slate-700">
                              {supplier.totalDelivered}
                            </td>
                            <td className="py-3.5 px-4 text-right tabular-nums">
                              <span
                                className={
                                  supplier.defectCount > 0
                                    ? "font-bold text-rose-700"
                                    : "text-slate-500"
                                }
                              >
                                {supplier.defectCount}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <button
                                type="button"
                                onClick={() => openPayout(supplier)}
                                disabled={supplier.balance <= 0}
                                aria-label={`${supplier.companyName} için hakediş öde`}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Hakediş Öde
                              </button>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobil kart görünümü */}
              <div className="xl:hidden space-y-3">
                {suppliers.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    Aktif tedarikçi bulunamadı.
                  </div>
                ) : (
                  suppliers.map((supplier) => (
                    <div
                      key={supplier.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-navy-900">
                            {supplier.companyName}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {supplier.city}
                            {supplier.user.phone
                              ? ` • ${supplier.user.phone}`
                              : ""}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                            Bakiye
                          </p>
                          <p className="text-base font-extrabold tabular-nums text-navy-900">
                            {formatTRY(supplier.balance)}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-xs">
                        <div className="rounded-xl bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">Teslimat</p>
                          <p className="font-bold tabular-nums text-navy-900">
                            {supplier.totalDelivered}
                          </p>
                        </div>
                        <div className="rounded-xl bg-slate-50 px-3 py-2">
                          <p className="text-[11px] text-slate-500">Arıza</p>
                          <p
                            className={`font-bold tabular-nums ${
                              supplier.defectCount > 0
                                ? "text-rose-700"
                                : "text-navy-900"
                            }`}
                          >
                            {supplier.defectCount}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => openPayout(supplier)}
                        disabled={supplier.balance <= 0}
                        aria-label={`${supplier.companyName} için hakediş öde`}
                        className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        Hakediş Öde
                      </button>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: Cari Hareketler */}
          {activeTab === "LEDGER" && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-3">
                <div>
                  <label
                    htmlFor="ledger-type"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    Hareket Tipi
                  </label>
                  <select
                    id="ledger-type"
                    value={ledgerType}
                    onChange={(e) =>
                      setLedgerType(e.target.value as "ALL" | LedgerType)
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  >
                    <option value="ALL">Tümü</option>
                    <option value="CREDIT_EARNED">Hakediş</option>
                    <option value="PAYOUT_PAID">Ödeme</option>
                    <option value="DEDUCTION_DEFECT">Arıza Kesintisi</option>
                  </select>
                </div>
                <div>
                  <label
                    htmlFor="ledger-status"
                    className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1"
                  >
                    Durum
                  </label>
                  <select
                    id="ledger-status"
                    value={ledgerStatus}
                    onChange={(e) =>
                      setLedgerStatus(e.target.value as "ALL" | LedgerStatus)
                    }
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                  >
                    <option value="ALL">Tümü</option>
                    <option value="PENDING">Bekliyor</option>
                    <option value="SETTLED">Kapandı</option>
                  </select>
                </div>
                <p className="text-[11px] font-semibold text-slate-500 pb-2.5">
                  Son 50 hareket
                </p>
              </div>

              <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Tarih</th>
                        <th className="py-3.5 px-4">Tedarikçi</th>
                        <th className="py-3.5 px-4">Tip</th>
                        <th className="py-3.5 px-4 text-right">Tutar</th>
                        <th className="py-3.5 px-4">Durum</th>
                        <th className="py-3.5 px-4">Açıklama</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {filteredLedger.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-10 text-center text-slate-500"
                          >
                            Hareket bulunamadı.
                          </td>
                        </tr>
                      ) : (
                        filteredLedger.map((entry) => (
                          <tr
                            key={entry.id}
                            className="hover:bg-slate-50/70 transition-colors"
                          >
                            <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                              {dateTimeFormatter.format(
                                new Date(entry.createdAt)
                              )}
                            </td>
                            <td className="py-3.5 px-4 font-bold text-navy-900">
                              {entry.supplier.companyName}
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold whitespace-nowrap">
                                {LEDGER_TYPE_LABELS[entry.type] ?? entry.type}
                              </span>
                            </td>
                            <td
                              className={`py-3.5 px-4 text-right font-extrabold tabular-nums whitespace-nowrap ${
                                entry.amount < 0
                                  ? "text-rose-700"
                                  : "text-emerald-700"
                              }`}
                            >
                              {formatTRY(entry.amount)}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                  entry.status === "SETTLED"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-amber-100 text-amber-800"
                                }`}
                              >
                                {LEDGER_STATUS_LABELS[entry.status] ??
                                  entry.status}
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 max-w-xs truncate">
                              {entry.description}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="xl:hidden space-y-3">
                {filteredLedger.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                    Hareket bulunamadı.
                  </div>
                ) : (
                  filteredLedger.map((entry) => (
                    <div
                      key={entry.id}
                      className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-navy-900">
                            {entry.supplier.companyName}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {dateTimeFormatter.format(new Date(entry.createdAt))}
                          </p>
                        </div>
                        <p
                          className={`text-base font-extrabold tabular-nums ${
                            entry.amount < 0
                              ? "text-rose-700"
                              : "text-emerald-700"
                          }`}
                        >
                          {formatTRY(entry.amount)}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[11px] font-bold">
                          {LEDGER_TYPE_LABELS[entry.type] ?? entry.type}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                            entry.status === "SETTLED"
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {LEDGER_STATUS_LABELS[entry.status] ?? entry.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600">
                        {entry.description}
                      </p>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* TAB: E-Fatura */}
          {activeTab === "INVOICES" && (
            <div className="space-y-5">
              {invoiceError && (
                <div
                  role="alert"
                  className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800"
                >
                  {invoiceError}
                </div>
              )}

              <section>
                <h2 className="text-lg font-bold text-navy-900 mb-2">
                  Bekleyen E-Faturalar
                </h2>

                <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-3.5 px-4">Sipariş</th>
                          <th className="py-3.5 px-4">Talep</th>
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
                              Bekleyen e-fatura yok.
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
                                  {dateFormatter.format(
                                    new Date(order.createdAt)
                                  )}
                                </td>
                                <td className="py-3.5 px-4 text-right">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleIssueInvoice(order)
                                    }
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

                <div className="xl:hidden space-y-3">
                  {pendingInvoices.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
                      Bekleyen e-fatura yok.
                    </div>
                  ) : (
                    pendingInvoices.map((order) => {
                      const busy = invoiceBusyId === order.id;
                      return (
                        <div
                          key={order.id}
                          className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <p className="font-mono text-xs font-bold text-navy-900">
                                {order.orderNo}
                              </p>
                              <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                                {order.inquiryCode}
                              </p>
                              <p className="text-xs text-slate-600 mt-1">
                                {order.supplierName}
                              </p>
                            </div>
                            <div className="text-right">
                              <p className="text-sm font-extrabold tabular-nums text-navy-900">
                                {formatTRY(order.customerPrice)}
                              </p>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {dateFormatter.format(new Date(order.createdAt))}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleIssueInvoice(order)}
                            disabled={busy}
                            aria-label={`${order.orderNo} için e-fatura kes`}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-wait"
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
                        </div>
                      );
                    })
                  )}
                </div>
              </section>

              <section>
                <h2 className="text-lg font-bold text-navy-900 mb-2">
                  Kesilmiş E-Faturalar
                </h2>

                <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          <th className="py-3.5 px-4">Fatura No</th>
                          <th className="py-3.5 px-4">Sipariş</th>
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
                          issuedInvoices.map((order) => (
                            <tr
                              key={order.id}
                              className="hover:bg-slate-50/70 transition-colors"
                            >
                              <td className="py-3.5 px-4 font-mono font-bold text-emerald-700">
                                {order.invoiceNo}
                              </td>
                              <td className="py-3.5 px-4 font-mono text-navy-900">
                                {order.orderNo}
                              </td>
                              <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-navy-900">
                                {formatTRY(order.customerPrice)}
                              </td>
                              <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                                {dateFormatter.format(new Date(order.createdAt))}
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
                    issuedInvoices.map((order) => (
                      <div
                        key={order.id}
                        className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-mono text-xs font-bold text-emerald-700">
                              {order.invoiceNo}
                            </p>
                            <p className="font-mono text-[11px] text-slate-500 mt-0.5">
                              {order.orderNo}
                            </p>
                          </div>
                          <div className="text-right">
                            <p className="text-sm font-extrabold tabular-nums text-navy-900">
                              {formatTRY(order.customerPrice)}
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                              {dateFormatter.format(new Date(order.createdAt))}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </section>
            </div>
          )}
        </>
      )}

      {/* Hakediş ödeme modalı */}
      <Sheet
        open={Boolean(payoutSupplier)}
        onOpenChange={(open) => {
          if (!open) closePayout();
        }}
        title="Hakediş Öde"
        description={payoutSupplier?.companyName}
        side="responsive"
        className="[--obp-sheet-max:42rem]"
        bodyClassName="obp-sheet-body--flush"
        preventClose={payoutSubmitting}
        disableDrag={payoutSubmitting}
        >
        {payoutSupplier && (
            <form onSubmit={handlePayoutSubmit} className="p-5 space-y-4">
              <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Güncel Bakiye
                </p>
                <p className="text-lg font-extrabold tabular-nums text-navy-900 mt-0.5">
                  {formatTRY(payoutSupplier.balance)}
                </p>
              </div>

              <div>
                <label
                  htmlFor="payout-amount"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Ödeme Tutarı (₺) *
                </label>
                <input
                  id="payout-amount"
                  ref={amountInputRef}
                  type="number"
                  min="0.01"
                  step="0.01"
                  required
                  value={payoutAmount}
                  onChange={(e) => setPayoutAmount(e.target.value)}
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="payout-description"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Açıklama
                </label>
                <input
                  id="payout-description"
                  type="text"
                  value={payoutDescription}
                  onChange={(e) => setPayoutDescription(e.target.value)}
                  placeholder="Örn: Ekim hakediş ödemesi"
                  className={INPUT}
                />
              </div>

              {payoutError && (
                <p role="alert" className="text-xs font-semibold text-rose-700">
                  {payoutError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closePayout}
                  disabled={payoutSubmitting}
                  className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold cursor-pointer disabled:opacity-50"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={payoutSubmitting}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-wait"
                >
                  {payoutSubmitting && (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  )}
                  <span>{payoutSubmitting ? "Ödeniyor..." : "Ödemeyi Kaydet"}</span>
                </button>
              </div>
            </form>
      )}
      </Sheet>
    </div>
  );
}
