"use client";

import React, { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, Loader2, MapPin, Send, Users } from "lucide-react";
import type { AdminInquiry } from "@/components/admin/RfqComparePanel";
import { formatTRY } from "@/types/domain";

export interface AdminSupplierRow {
  id: string;
  companyName: string;
  city: string;
  isApproved: boolean;
  user?: { phone: string | null } | null;
}

export function matchesInquirySearch(item: AdminInquiry, query: string): boolean {
  if (!query) return true;
  return (
    item.code.toLowerCase().includes(query) ||
    (item.partCode ?? "").toLowerCase().includes(query) ||
    (item.brand ?? "").toLowerCase().includes(query) ||
    (item.customerName ?? "").toLowerCase().includes(query) ||
    item.customerPhone.toLowerCase().includes(query)
  );
}

export function compareNewestFirst(a: AdminInquiry, b: AdminInquiry): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/** Kabul edilen tedarikçi: seçili teklif veya ACCEPTED durumundaki kayıt. */
export function getAcceptedOffer(item: AdminInquiry) {
  return (
    item.offers.find((offer) => offer.id === item.selectedOfferId) ??
    item.offers.find((offer) => offer.status === "ACCEPTED") ??
    null
  );
}

export function getLowestOfferPrice(item: AdminInquiry): number | null {
  if (item.offers.length === 0) return null;
  return Math.min(...item.offers.map((offer) => offer.purchasePrice));
}

type BroadcastChannel = "SMS" | "WHATSAPP" | "PANEL";

export const BROADCAST_CHANNELS: { key: BroadcastChannel; label: string }[] = [
  { key: "SMS", label: "SMS" },
  { key: "WHATSAPP", label: "WhatsApp" },
  { key: "PANEL", label: "Panel" },
];

export function getStatusPillClass(status: string): string {
  switch (status) {
    case "NEW":
      return "bg-orange-100 text-orange-800 border-orange-200";
    case "BROADCASTED":
      return "bg-sky-100 text-sky-800 border-sky-200";
    case "QUOTES_RECEIVED":
      return "bg-indigo-100 text-indigo-800 border-indigo-200";
    case "OFFER_SENT":
      return "bg-amber-100 text-amber-800 border-amber-200";
    case "TEST_FAILED":
    case "RETURN_REQUESTED":
    case "CANCELLED":
      return "bg-rose-100 text-rose-800 border-rose-200";
    case "TEST_PASSED":
    case "SHIPPED_TO_CUSTOMER":
    case "DELIVERED":
      return "bg-emerald-100 text-emerald-800 border-emerald-200";
    default:
      return "bg-slate-100 text-slate-700 border-slate-200";
  }
}

/** API yeni hizmet alanlarını döner; tip geçişi tek yerde tutulur. */
type InquiryServiceFlags = {
  coreExchange: boolean | null;
  coreExchangeDeposit: number | null;
  vinProgramming: boolean | null;
  vinProgrammingFee: number | null;
};

export function ServiceBadges({
  inquiry,
  className = "",
}: {
  inquiry: AdminInquiry;
  className?: string;
}) {
  const flags = inquiry as unknown as InquiryServiceFlags;
  const hasCoreExchange = flags.coreExchange === true;
  const hasVinProgramming = flags.vinProgramming === true;
  if (!hasCoreExchange && !hasVinProgramming) return null;

  return (
    <div className={`flex flex-wrap items-center gap-1.5 ${className}`}>
      {hasCoreExchange && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-emerald-200 bg-emerald-50 text-emerald-800 text-[10px] font-bold whitespace-nowrap">
          Eski beyin iadesi
          {typeof flags.coreExchangeDeposit === "number"
            ? ` · ${formatTRY(flags.coreExchangeDeposit)}`
            : ""}
        </span>
      )}
      {hasVinProgramming && (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full border border-sky-200 bg-sky-50 text-sky-800 text-[10px] font-bold whitespace-nowrap">
          VIN programlama
          {typeof flags.vinProgrammingFee === "number"
            ? ` · ${formatTRY(flags.vinProgrammingFee)}`
            : ""}
        </span>
      )}
    </div>
  );
}

interface BroadcastFeedback {
  type: "success" | "error";
  text: string;
}

export function BroadcastSection({
  inquiry,
  onPublished,
}: {
  inquiry: AdminInquiry;
  onPublished: () => void;
}) {
  const locked = Boolean(inquiry.order);
  const [suppliers, setSuppliers] = useState<AdminSupplierRow[]>([]);
  const [loadingSuppliers, setLoadingSuppliers] = useState(!locked);
  const [allApproved, setAllApproved] = useState(true);
  const [selectedSupplierIds, setSelectedSupplierIds] = useState<string[]>([]);
  const [channelState, setChannelState] = useState<Record<BroadcastChannel, boolean>>({
    SMS: false,
    WHATSAPP: true,
    PANEL: false,
  });
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<BroadcastFeedback | null>(null);

  useEffect(() => {
    if (locked) {
      setLoadingSuppliers(false);
      return;
    }
    let cancelled = false;
    setLoadingSuppliers(true);
    fetch("/api/admin/suppliers?limit=200", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("http"))))
      .then((data: { suppliers?: AdminSupplierRow[] }) => {
        if (cancelled) return;
        setSuppliers((data.suppliers ?? []).filter((s) => s.isApproved));
      })
      .catch(() => {
        if (!cancelled) {
          setFeedback({
            type: "error",
            text: "Tedarikçi listesi yüklenemedi. Sayfayı yenileyip tekrar deneyin.",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingSuppliers(false);
      });
    return () => {
      cancelled = true;
    };
  }, [locked]);

  const selectedChannels = BROADCAST_CHANNELS.filter(
    (channel) => channelState[channel.key]
  ).map((channel) => channel.key);

  const toggleSupplier = (supplierId: string) => {
    setSelectedSupplierIds((prev) =>
      prev.includes(supplierId)
        ? prev.filter((item) => item !== supplierId)
        : [...prev, supplierId]
    );
  };

  const handlePublish = async () => {
    if (selectedChannels.length === 0) {
      setFeedback({ type: "error", text: "En az bir kanal seçin." });
      return;
    }
    if (!allApproved && selectedSupplierIds.length === 0) {
      setFeedback({ type: "error", text: "En az bir tedarikçi seçin." });
      return;
    }

    setSending(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/inquiries/${inquiry.id}/broadcast`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          channels: selectedChannels,
          ...(allApproved ? {} : { supplierIds: selectedSupplierIds }),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Yayın başarısız oldu.",
        });
        return;
      }
      const supplierCount = data.supplierCount ?? data.notifiedSupplierCount ?? 0;
      const channelCount = Array.isArray(data.channels)
        ? data.channels.length
        : selectedChannels.length;
      setFeedback({
        type: "success",
        text: `${supplierCount} tedarikçiye ${channelCount} kanal ile yayınlandı`,
      });
      onPublished();
    } catch {
      setFeedback({
        type: "error",
        text: "Yayın sırasında bağlantı hatası oluştu.",
      });
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-navy-900 flex items-center gap-2">
          <Send className="w-4 h-4 text-orange-500" />
          <span>Tedarikçilere Yayınla</span>
        </h3>
        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
          <Users className="w-3.5 h-3.5" />
          {loadingSuppliers ? "Yükleniyor..." : `${suppliers.length} onaylı tedarikçi`}
        </span>
      </div>

      {locked ? (
        <div className="rounded-xl bg-slate-100 border border-slate-200 px-3 py-2.5 text-xs font-medium text-slate-600">
          Siparişe dönüşmüş talep yeniden yayınlanamaz.
        </div>
      ) : (
        <>
          <button
            type="button"
            role="switch"
            aria-checked={allApproved}
            onClick={() => setAllApproved((prev) => !prev)}
            className="inline-flex items-center gap-2 cursor-pointer"
          >
            <span
              className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
                allApproved ? "bg-orange-500" : "bg-slate-300"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-[transform] duration-150 ${
                  allApproved ? "translate-x-[18px]" : "translate-x-0.5"
                }`}
              />
            </span>
            <span className="text-xs font-semibold text-navy-900">
              Tüm onaylı tedarikçiler
            </span>
          </button>

          {!allApproved && (
            <div className="rounded-xl border border-slate-200 bg-white max-h-44 overflow-y-auto divide-y divide-slate-100">
              {loadingSuppliers ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Tedarikçiler yükleniyor...
                </div>
              ) : suppliers.length === 0 ? (
                <div className="p-4 text-center text-xs text-slate-500">
                  Onaylı tedarikçi bulunamadı.
                </div>
              ) : (
                suppliers.map((supplier) => (
                  <label
                    key={supplier.id}
                    className="flex items-center gap-2.5 px-3 py-2 text-xs hover:bg-slate-50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedSupplierIds.includes(supplier.id)}
                      onChange={() => toggleSupplier(supplier.id)}
                      className="h-4 w-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500/30"
                    />
                    <span className="min-w-0">
                      <span className="block font-semibold text-navy-900 truncate">
                        {supplier.companyName}
                      </span>
                      <span className="flex items-center gap-1 text-[11px] text-slate-500">
                        <MapPin className="w-3 h-3" />
                        {supplier.city}
                      </span>
                    </span>
                  </label>
                ))
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-600">Kanallar:</span>
            {BROADCAST_CHANNELS.map((channel) => {
              const active = channelState[channel.key];
              return (
                <label
                  key={channel.key}
                  className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-semibold cursor-pointer transition-colors ${
                    active
                      ? "border-orange-300 bg-orange-50 text-orange-800"
                      : "border-slate-200 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={active}
                    onChange={() =>
                      setChannelState((prev) => ({
                        ...prev,
                        [channel.key]: !prev[channel.key],
                      }))
                    }
                    className="h-3.5 w-3.5 rounded border-slate-300 text-orange-500 focus:ring-orange-500/30"
                  />
                  {channel.label}
                </label>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handlePublish}
            disabled={sending}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer"
          >
            {sending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>{sending ? "Yayınlanıyor..." : "Seçilen Kanallarla Yayınla"}</span>
          </button>

          {feedback?.type === "success" && (
            <div
              role="status"
              className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2.5 text-xs font-semibold text-emerald-800 flex items-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
          {feedback?.type === "error" && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2.5 text-xs font-semibold text-rose-800 flex items-center gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
