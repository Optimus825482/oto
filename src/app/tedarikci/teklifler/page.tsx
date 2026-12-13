"use client";

import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { useCompanyInfo } from "@/lib/useCompanyInfo";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  Barcode,
  CheckCircle2,
  Clock3,
  Cpu,
  Loader2,
  MapPin,
  PackageCheck,
  Phone,
  Printer,
  RefreshCw,
  Tag,
  Truck,
  Undo2,
  XCircle,
} from "lucide-react";
import { INQUIRY_STATUS_LABELS, PART_CATEGORIES, formatTRY } from "@/types/domain";

type OfferStatus = "PENDING" | "ACCEPTED" | "REJECTED";

interface MyOfferOrder {
  id: string;
  orderNo: string;
  status: string;
  paymentStatus: string;
  purchasePrice: number;
  inboundCargoCode: string | null;
  inboundTrackingNo: string | null;
  createdAt: string;
}

interface MyOfferItem {
  id: string;
  status: OfferStatus;
  purchasePrice: number;
  shippingDays: number;
  conditionNote: string;
  photoUrls: string[];
  createdAt: string;
  inquiry: {
    id: string;
    code: string;
    partCode: string | null;
    brand: string | null;
    category: string;
    vin: string | null;
    status: string;
    createdAt: string;
    order: MyOfferOrder | null;
  };
}

const STATUS_META: Record<
  OfferStatus,
  { label: string; className: string; icon: typeof CheckCircle2 }
> = {
  ACCEPTED: {
    label: "Kabul Edildi",
    className: "bg-emerald-50 text-emerald-700 border-emerald-200",
    icon: CheckCircle2,
  },
  REJECTED: {
    label: "Reddedildi",
    className: "bg-rose-50 text-rose-700 border-rose-200",
    icon: XCircle,
  },
  PENDING: {
    label: "Beklemede",
    className: "bg-amber-50 text-amber-700 border-amber-200",
    icon: Clock3,
  },
};

const FILTERS: { key: "ALL" | OfferStatus; label: string }[] = [
  { key: "ALL", label: "Tümü" },
  { key: "PENDING", label: "Beklemede" },
  { key: "ACCEPTED", label: "Kabul Edildi" },
  { key: "REJECTED", label: "Reddedildi" },
];

function formatDateTR(iso: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

function categoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

export default function TedarikciTekliflerPage() {
  const [offers, setOffers] = useState<MyOfferItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | OfferStatus>("ALL");
  const [shippingId, setShippingId] = useState<string | null>(null);
  const [printingOrderId, setPrintingOrderId] = useState<string | null>(null);
  const [withdrawingId, setWithdrawingId] = useState<string | null>(null);
  const company = useCompanyInfo();

  const loadOffers = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/supplier/offers?limit=100", {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Teklifler yüklenemedi.");
      setOffers(Array.isArray(data?.offers) ? data.offers : []);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Teklifler alınırken hata oluştu."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOffers(false);
  }, [loadOffers]);
  useLiveRefresh(() => loadOffers(true));

  useEffect(() => {
    function handleAfterPrint() {
      setPrintingOrderId(null);
    }
    window.addEventListener("afterprint", handleAfterPrint);
    return () => window.removeEventListener("afterprint", handleAfterPrint);
  }, []);

  async function handleShipToHub(orderId: string) {
    setShippingId(orderId);
    setError(null);
    try {
      const res = await fetch(`/api/supplier/orders/${orderId}/ship`, {
        method: "POST",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Kargo kodu üretilemedi.");
      await loadOffers(true);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Sevk sırasında hata oluştu."
      );
    } finally {
      setShippingId(null);
    }
  }

  async function handleWithdraw(offerId: string) {
    if (!window.confirm("Bu teklifi geri çekmek istediğinize emin misiniz?")) return;
    setWithdrawingId(offerId);
    setError(null);
    try {
      const res = await fetch(
        `/api/supplier/offers?id=${encodeURIComponent(offerId)}`,
        { method: "DELETE" }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Teklif geri çekilemedi.");
      setOffers((prev) => prev.filter((o) => o.id !== offerId));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Teklif geri çekilirken hata oluştu."
      );
    } finally {
      setWithdrawingId(null);
    }
  }

  function handlePrintLabel(orderId: string) {
    setPrintingOrderId(orderId);
    window.setTimeout(() => window.print(), 60);
  }

  const visibleOffers = useMemo(
    () => offers.filter((offer) => filter === "ALL" || offer.status === filter),
    [offers, filter]
  );

  const counts = useMemo(
    () => ({
      ALL: offers.length,
      PENDING: offers.filter((o) => o.status === "PENDING").length,
      ACCEPTED: offers.filter((o) => o.status === "ACCEPTED").length,
      REJECTED: offers.filter((o) => o.status === "REJECTED").length,
    }),
    [offers]
  );

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-navy-900">Tekliflerim</h1>
          <p className="mt-1 text-sm text-slate-600">
            Verdiğiniz tekliflerin durumu. Kabul edilen ve ödemesi alınan
            teklifler için sevk etiketi açılır.
          </p>
        </div>
        <button
          type="button"
          onClick={() => loadOffers(true)}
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
          className="no-print flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}

      {/* Filtreler */}
      <div className="no-print flex flex-wrap items-center gap-2">
        {FILTERS.map((item) => {
          const active = filter === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              aria-pressed={active}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-colors cursor-pointer ${
                active
                  ? "border-navy-900 bg-navy-900 text-white"
                  : "border-slate-300 bg-white text-slate-700 hover:border-orange-400"
              }`}
            >
              {item.label} ({counts[item.key]})
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 flex flex-col items-center justify-center gap-3">
          <Loader2 className="w-7 h-7 animate-spin text-orange-500" />
          <p className="text-sm text-slate-600">Teklifler yükleniyor...</p>
        </div>
      ) : visibleOffers.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center text-sm text-slate-500">
          <PackageCheck className="w-8 h-8 text-slate-300 mx-auto mb-2" />
          Bu durumda teklif bulunmuyor. Talepler sayfasından yeni teklif
          verebilirsiniz.
        </div>
      ) : (
        <div className="space-y-4">
          {visibleOffers.map((offer) => {
            const meta = STATUS_META[offer.status];
            const StatusIcon = meta.icon;
            const order = offer.inquiry.order;
            const showShip =
              order?.status === "PAID" && !order.inboundCargoCode;
            const isHiddenForPrint =
              printingOrderId !== null && printingOrderId !== order?.id;

            return (
              <article
                key={offer.id}
                className={`rounded-2xl bg-white border border-slate-200 p-5 sm:p-6 shadow-2xs space-y-4 ${
                  isHiddenForPrint ? "print:hidden" : ""
                }`}
              >
                <div className="no-print flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-mono font-semibold text-slate-700">
                        Talep: {offer.inquiry.code}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-bold ${meta.className}`}
                      >
                        <StatusIcon className="w-3.5 h-3.5" />
                        {meta.label}
                      </span>
                      <span className="text-xs text-slate-500">
                        {formatDateTR(offer.createdAt)}
                      </span>
                    </div>
                    <h2 className="flex items-center gap-2 pt-1 text-lg font-bold text-navy-900">
                      <Cpu className="w-4 h-4 shrink-0 text-orange-600" />
                      <span className="font-mono">
                        {offer.inquiry.partCode || "Parça kodu belirtilmedi"}
                      </span>
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600">
                      {offer.inquiry.brand || "Genel"} •{" "}
                      {categoryLabel(offer.inquiry.category)}
                      {offer.inquiry.vin ? ` • VIN: ${offer.inquiry.vin}` : ""}
                    </p>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Verdiğiniz Teklif
                    </span>
                    <span className="text-xl font-bold text-navy-900">
                      {formatTRY(offer.purchasePrice)}
                    </span>
                    <span className="mt-1 block text-xs text-slate-500">
                      {offer.shippingDays} iş günü kargo
                    </span>
                  </div>
                </div>

                <p className="no-print rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700">
                  {offer.conditionNote}
                </p>

                {offer.status === "REJECTED" && (
                  <p className="no-print rounded-xl border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-800">
                    <span className="font-bold">Sebep:</span> Başka teklif seçildi.
                  </p>
                )}

                {offer.status === "PENDING" &&
                  (offer.inquiry.status === "BROADCASTED" ||
                    offer.inquiry.status === "QUOTES_RECEIVED") && (
                    <div className="no-print flex justify-end">
                      <button
                        type="button"
                        onClick={() => handleWithdraw(offer.id)}
                        disabled={withdrawingId === offer.id}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3.5 py-2 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
                      >
                        {withdrawingId === offer.id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <Undo2 className="w-3.5 h-3.5" />
                        )}
                        <span>Teklifi Geri Çek</span>
                      </button>
                    </div>
                  )}

                {/* Kabul edildi + sipariş durumu */}
                {offer.status === "ACCEPTED" && (
                  <div className="no-print rounded-xl border border-emerald-200 bg-emerald-50/70 px-4 py-3 text-xs sm:text-sm text-emerald-900">
                    {order ? (
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold">
                          Sipariş: {order.orderNo}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 font-semibold text-emerald-800 border border-emerald-200">
                          {INQUIRY_STATUS_LABELS[order.status] ?? order.status}
                        </span>
                        <span className="text-emerald-800">
                          Müşteri ödemesi:{" "}
                          {order.paymentStatus === "ESCROW_HELD"
                            ? "Güvence hesabında"
                            : order.paymentStatus}
                        </span>
                      </div>
                    ) : (
                      <span>
                        Teklifiniz kabul edildi. Müşteri ödemesi alındığında
                        sevk etiketi burada açılacak.
                      </span>
                    )}
                  </div>
                )}

                {/* Merkeze kargola */}
                {order && showShip && (
                  <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-slate-100 pt-3">
                    <p className="text-xs sm:text-sm text-slate-600">
                      Ödeme alındı. Kargo kodu oluşturup parçayı merkeze
                      gönderin.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleShipToHub(order.id)}
                      disabled={shippingId === order.id}
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition-[background-color,transform] duration-150 hover:bg-orange-700 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
                    >
                      {shippingId === order.id ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin" />
                          <span>Kargo Kodu Üretiliyor...</span>
                        </>
                      ) : (
                        <>
                          <Truck className="w-4 h-4" />
                          <span>Kargo Kodu Üret &amp; Merkeze Sevk Et</span>
                        </>
                      )}
                    </button>
                  </div>
                )}

                {/* Sevk etiketi */}
                {order?.inboundCargoCode && (
                  <div className="rounded-xl border-2 border-dashed border-navy-900/30 bg-slate-50 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200 pb-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white">
                          <Barcode className="h-5 w-5 text-orange-400" />
                        </div>
                        <div>
                          <h3 className="text-sm sm:text-base font-bold text-navy-900">
                            OtoBeyinPazari Test Merkezi Sevk Etiketi
                          </h3>
                          <p className="text-xs text-slate-500">
                            Sipariş No: {order.orderNo} • Parça:{" "}
                            {offer.inquiry.partCode || "—"}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePrintLabel(order.id)}
                        className="no-print self-start sm:self-auto inline-flex items-center gap-1.5 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-navy-800 cursor-pointer"
                      >
                        <Printer className="w-4 h-4 text-orange-400" />
                        <span>Sevk Etiketini Yazdır</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Anlaşmalı Kargo / Sevk Kodu
                        </span>
                        <span className="mt-1 block font-mono text-lg font-bold text-navy-900">
                          {order.inboundCargoCode}
                        </span>
                      </div>
                      <div className="rounded-lg border border-slate-200 bg-white p-3">
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Takip Numarası
                        </span>
                        <span className="mt-1 block font-mono text-lg font-bold text-orange-700">
                          {order.inboundTrackingNo || "Oluşturuldu"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-start gap-2.5 rounded-lg border border-slate-200 bg-white p-3 text-xs text-slate-700 sm:text-sm">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-orange-600" />
                      <div>
                        <span className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                          Teslimat Merkezi Adresi
                        </span>
                        <span className="font-semibold text-navy-900">
                          {company.companyName} — {company.companyAddress}
                        </span>
                        <span className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                          <span className="inline-flex items-center gap-1">
                            <Phone className="h-3.5 w-3.5" />
                            {company.companyPhone}
                          </span>
                          {company.companyEmail && (
                            <span className="inline-flex items-center gap-1">
                              <Tag className="h-3.5 w-3.5" />
                              {company.companyEmail}
                            </span>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
