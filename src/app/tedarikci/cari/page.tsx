"use client";

import { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { formatTRY } from "@/types/domain";
import SupplierAccountSettings from "@/components/supplier/SupplierAccountSettings";

interface SupplierLedgerProfile {
  companyName: string;
  city: string;
  district: string | null;
  totalDelivered: number;
  defectCount: number;
  balance: number;
  isApproved: boolean;
}

interface SupplierLedgerEntryItem {
  id: string;
  orderId: string | null;
  type: "CREDIT_EARNED" | "PAYOUT_PAID" | "DEDUCTION_DEFECT";
  amount: number;
  description: string;
  status: "PENDING" | "SETTLED";
  createdAt: string;
}

interface SupplierLedgerSummary {
  pendingTotal: number;
  paidTotal: number;
  payoutCount: number;
  earnedTotal: number;
  deductionTotal: number;
}

const ENTRY_TYPE_LABELS: Record<SupplierLedgerEntryItem["type"], string> = {
  CREDIT_EARNED: "Hakediş Kazancı",
  PAYOUT_PAID: "Hakediş Ödemesi",
  DEDUCTION_DEFECT: "Arızalı İade Kesintisi",
};

function formatDateTR(iso: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export default function TedarikciCariPage() {
  const [profile, setProfile] = useState<SupplierLedgerProfile | null>(null);
  const [entries, setEntries] = useState<SupplierLedgerEntryItem[]>([]);
  const [summary, setSummary] = useState<SupplierLedgerSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [query, setQuery] = useState("");

  const loadLedger = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    setError(null);

    try {
      const res = await fetch("/api/supplier/ledger", { cache: "no-store" });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || "Cari hesap bilgileri yüklenemedi.");
      }
      setProfile(data?.profile ?? null);
      setEntries(Array.isArray(data?.entries) ? data.entries : []);
      setSummary(data?.summary ?? null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Cari hesap verileri alınırken bir hata oluştu."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadLedger(false);
  }, [loadLedger]);

  const visibleEntries = entries.filter((e) => {
    if (typeFilter !== "ALL" && e.type !== typeFilter) return false;
    if (statusFilter !== "ALL" && e.status !== statusFilter) return false;
    const q = query.trim().toLowerCase();
    return !q || e.description.toLowerCase().includes(q);
  });

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">
            Hesabım
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            {profile?.companyName}
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadLedger(true)}
          disabled={refreshing}
          className="self-start sm:self-auto inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 px-4 py-2 text-sm font-semibold text-navy-900 shadow-2xs transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin text-orange-500" : ""}`}
          />
          <span>Yenile</span>
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-orange-500" />
          <p className="text-sm text-slate-600">
            Cari hesap hareketleri yükleniyor...
          </p>
        </div>
      ) : (
        <>
          {/* Özet Kartları */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="rounded-2xl bg-navy-900 text-white border border-navy-800 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-300">
                  Ödeme Durumu
                </span>
                <Clock3 className="w-4 h-4 text-orange-400" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-amber-300">
                Beklemede
              </p>
              <p className="text-[11px] text-slate-300 mt-1">
                {profile
                  ? `Bekleyen hakediş: ${formatTRY(profile.balance)}`
                  : "Hakediş ödemeleri merkez onayıyla yapılır"}
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  Testten Geçen Teslimat
                </span>
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-emerald-700">
                {profile ? profile.totalDelivered : 0}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Tezgâh onaylı parça adedi
              </p>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-500">
                  Arızalı İade Sayısı
                </span>
                <AlertTriangle className="w-4 h-4 text-rose-600" />
              </div>
              <p className="mt-2.5 text-2xl font-bold text-rose-600">
                {profile ? profile.defectCount : 0}
              </p>
              <p className="text-[11px] text-slate-500 mt-1">
                Test lab reddedilen parça
              </p>
            </div>
          </section>

          {/* Ödeme Talep Özeti */}
          {summary && (
            <section
              aria-label="Ödeme özeti"
              className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs"
            >
              <div className="flex items-center gap-2">
                <Wallet className="w-4 h-4 text-orange-600" />
                <h2 className="text-base font-bold text-navy-900">Ödeme Özeti</h2>
              </div>
              <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl bg-orange-50 border border-orange-200 p-3.5">
                  <dt className="text-[11px] font-semibold text-orange-800">Bekleyen Hakediş</dt>
                  <dd className="mt-1 text-lg font-bold text-orange-700">{formatTRY(summary.pendingTotal)}</dd>
                </div>
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5">
                  <dt className="text-[11px] font-semibold text-emerald-800">
                    Ödenen ({summary.payoutCount} ödeme)
                  </dt>
                  <dd className="mt-1 text-lg font-bold text-emerald-700">{formatTRY(summary.paidTotal)}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5">
                  <dt className="text-[11px] font-semibold text-slate-600">Toplam Hakediş</dt>
                  <dd className="mt-1 text-lg font-bold text-navy-900">{formatTRY(summary.earnedTotal)}</dd>
                </div>
                <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5">
                  <dt className="text-[11px] font-semibold text-rose-800">İade Kesintileri</dt>
                  <dd className="mt-1 text-lg font-bold text-rose-700">{formatTRY(summary.deductionTotal)}</dd>
                </div>
              </dl>
              <p className="mt-3 text-[11px] text-slate-500">
                Bekleyen hakediş, test onayı almış ve henüz ödenmemiş tutardır. Ödemeler
                kayıtlı IBAN&apos;ınıza merkez onayıyla yapılır.
              </p>
            </section>
          )}

          {/* Cari Hareketler Tablosu */}
          <section className="rounded-2xl bg-white border border-slate-200 shadow-2xs overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <h2 className="text-base font-bold text-navy-900">
                Cari Hesap Hareketleri
              </h2>
              <span className="text-xs font-medium text-slate-500">
                Toplam {visibleEntries.length} / {entries.length} kayıt
              </span>
            </div>

            {entries.length > 0 && (
              <div className="px-5 py-3 border-b border-slate-100 flex flex-col sm:flex-row gap-2">
                <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="ALL">Tüm işlem tipleri</option>
                  {Object.entries(ENTRY_TYPE_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>{v}</option>
                  ))}
                </select>
                <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm">
                  <option value="ALL">Tüm durumlar</option>
                  <option value="PENDING">Beklemede</option>
                  <option value="SETTLED">Ödenen</option>
                </select>
                <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Açıklamada ara" className="sm:flex-1 rounded-xl border border-slate-300 px-3.5 py-2 text-sm outline-none focus:border-orange-500" />
              </div>
            )}

            {entries.length === 0 ? (
              <div className="p-10 text-center text-sm text-slate-500">
                Henüz cari hesap hareketi bulunmuyor. Test laboratuvarı onayı
                sonrası hakedişleriniz burada listelenecektir.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                      <th className="py-3 px-4 sm:px-5">Tarih</th>
                      <th className="py-3 px-4 sm:px-5">Açıklama</th>
                      <th className="py-3 px-4 sm:px-5">İşlem Tipi</th>
                      <th className="py-3 px-4 sm:px-5 text-right">Tutar</th>
                      <th className="py-3 px-4 sm:px-5 text-right">Durum</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {visibleEntries.map((entry) => {
                      const isPositive = entry.amount >= 0;
                      const formattedAmount = `${
                        isPositive ? "+" : "-"
                      }${formatTRY(Math.abs(entry.amount))}`;

                      return (
                        <tr
                          key={entry.id}
                          className="hover:bg-slate-50/70 transition-colors"
                        >
                          <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap text-xs sm:text-sm text-slate-600">
                            {formatDateTR(entry.createdAt)}
                          </td>
                          <td className="py-3.5 px-4 sm:px-5 font-medium text-navy-900">
                            {entry.description}
                          </td>
                          <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
                            <span className="inline-flex items-center rounded-md bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                              {ENTRY_TYPE_LABELS[entry.type] || entry.type}
                            </span>
                          </td>
                          <td
                            className={`py-3.5 px-4 sm:px-5 whitespace-nowrap text-right font-bold ${
                              entry.type === "DEDUCTION_DEFECT"
                                ? "text-rose-600"
                                : isPositive
                                ? "text-emerald-600"
                                : "text-navy-900"
                            }`}
                          >
                            {formattedAmount}
                          </td>
                          <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap text-right">
                            <span
                              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                                entry.status === "SETTLED"
                                  ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                  : "bg-orange-50 text-orange-700 border border-orange-200"
                              }`}
                            >
                              {entry.status === "SETTLED"
                                ? "Ödendi"
                                : "Beklemede"}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <SupplierAccountSettings />
        </>
      )}
    </div>
  );
}
