"use client";

import { useLiveRefresh } from "@/lib/useLiveRefresh";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  Bell,
  CheckCircle2,
  ChevronRight,
  FlaskConical,
  Inbox,
  Loader2,
  MapPin,
  MessageSquare,
  RefreshCw,
  Search,
  Send,
  Truck,
  Users,
} from "lucide-react";
import RfqComparePanel, {
  AdminInquiry,
} from "@/components/admin/RfqComparePanel";
import { CsvDownloadButton } from "@/components/admin/CsvDownloadButton";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { Sheet } from "@/components/ui/Sheet";
import { INQUIRY_STATUS_LABELS, formatTRY } from "@/types/domain";

interface DashboardKpis {
  totalInquiries: number;
  newInquiries: number;
  awaitingQuotes: number;
  activeOrders: number;
  inTestLab: number;
  passedTests: number;
  totalRevenue: number;
  totalNetProfit: number;
}

interface NotificationLogItem {
  id: string;
  channel: "SMS" | "WHATSAPP" | "PANEL";
  recipient: string;
  template: string;
  message: string;
  status: string;
  createdAt: string;
}

interface AdminSupplierRow {
  id: string;
  companyName: string;
  city: string;
  isApproved: boolean;
  user?: { phone: string | null } | null;
}

/** Talep listesi filtreleri (üst ana sekme: Talepler). */
type FilterTab = "ALL" | "NEW" | "PUBLISHED";

const FILTER_TABS: { key: FilterTab; label: string }[] = [
  { key: "ALL", label: "Tümü" },
  { key: "NEW", label: "Yeni" },
  { key: "PUBLISHED", label: "Yayınlananlar" },
];

/** Yayınlanmış ve teklif süreci ilerlemiş durumlar — Tedarik sekmesinin evreni. */
const PUBLISHED_STATUSES = new Set([
  "BROADCASTED",
  "QUOTES_RECEIVED",
  "OFFER_SENT",
]);

type MainTab = "INQUIRIES" | "SUPPLY";

function matchesInquirySearch(item: AdminInquiry, query: string): boolean {
  if (!query) return true;
  return (
    item.code.toLowerCase().includes(query) ||
    (item.partCode ?? "").toLowerCase().includes(query) ||
    (item.brand ?? "").toLowerCase().includes(query) ||
    (item.customerName ?? "").toLowerCase().includes(query) ||
    item.customerPhone.toLowerCase().includes(query)
  );
}

function compareNewestFirst(a: AdminInquiry, b: AdminInquiry): number {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/** Kabul edilen tedarikçi: seçili teklif veya ACCEPTED durumundaki kayıt. */
function getAcceptedOffer(item: AdminInquiry) {
  return (
    item.offers.find((offer) => offer.id === item.selectedOfferId) ??
    item.offers.find((offer) => offer.status === "ACCEPTED") ??
    null
  );
}

function getLowestOfferPrice(item: AdminInquiry): number | null {
  if (item.offers.length === 0) return null;
  return Math.min(...item.offers.map((offer) => offer.purchasePrice));
}

type BroadcastChannel = "SMS" | "WHATSAPP" | "PANEL";

const BROADCAST_CHANNELS: { key: BroadcastChannel; label: string }[] = [
  { key: "SMS", label: "SMS" },
  { key: "WHATSAPP", label: "WhatsApp" },
  { key: "PANEL", label: "Panel" },
];

function getStatusPillClass(status: string): string {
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

function ServiceBadges({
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

function BroadcastSection({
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

function InquiryDetailDialog({
  inquiry,
  onClose,
  onUpdated,
}: {
  inquiry: AdminInquiry;
  onClose: () => void;
  onUpdated: () => void;
}) {
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={inquiry.code}
      description={`${inquiry.brand || "Marka Belirsiz"}${
        inquiry.partCode ? ` • ${inquiry.partCode}` : ""
      } • ${new Date(inquiry.createdAt).toLocaleString("tr-TR")}`}
      closeLabel="Detay penceresini kapat"
      className="[--obp-sheet-max:64rem]"
      bodyClassName="obp-sheet-body--flush"
    >
        <div className="p-4 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getStatusPillClass(
                inquiry.status
              )}`}
            >
              {INQUIRY_STATUS_LABELS[inquiry.status] || inquiry.status}
            </span>
            <ServiceBadges inquiry={inquiry} />
          </div>
          <BroadcastSection
            key={inquiry.id}
            inquiry={inquiry}
            onPublished={onUpdated}
          />
          <RfqComparePanel inquiry={inquiry} onUpdated={onUpdated} />
        </div>
    </Sheet>
  );
}

export default function AdminDashboardPage() {
  const [kpis, setKpis] = useState<DashboardKpis | null>(null);
  const [notifications, setNotifications] = useState<NotificationLogItem[]>([]);
  const [inquiries, setInquiries] = useState<AdminInquiry[]>([]);
  const [detailInquiryId, setDetailInquiryId] = useState<string>("");
  const [mainTab, setMainTab] = useState<MainTab>("INQUIRIES");
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [forbiddenInquiries, setForbiddenInquiries] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    setErrorMsg(null);
    try {
      const [dashRes, inqRes] = await Promise.all([
        fetch("/api/admin/dashboard", { cache: "no-store" }),
        fetch("/api/admin/inquiries", { cache: "no-store" }),
      ]);

      if (dashRes.ok) {
        const dashData = await dashRes.json();
        setKpis(dashData.kpis ?? null);
        setNotifications(dashData.recentNotifications ?? []);
      }

      if (inqRes.status === 403) {
        setForbiddenInquiries(true);
        setInquiries([]);
      } else if (inqRes.ok) {
        setForbiddenInquiries(false);
        const inqData = await inqRes.json();
        const list: AdminInquiry[] = inqData.inquiries ?? [];
        setInquiries(list);
      } else {
        const err = await inqRes.json().catch(() => ({}));
        setErrorMsg(err.error || "Talepler yüklenemedi.");
      }
    } catch {
      setErrorMsg("Operasyon verileri alınırken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData(false);
  }, [loadData]);
  useLiveRefresh(() => loadData(true));

  const filteredInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries
      .filter((item) => {
        if (activeTab === "NEW" && item.status !== "NEW") return false;
        if (
          activeTab === "PUBLISHED" &&
          !PUBLISHED_STATUSES.has(item.status)
        ) {
          return false;
        }
        return matchesInquirySearch(item, q);
      })
      .sort(compareNewestFirst);
  }, [inquiries, activeTab, searchQuery]);

  /** Tedarik sekmesi: yayınlanmış, teklifleri gelen/incelenen ve anlaşılan talepler. */
  const supplyInquiries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return inquiries
      .filter(
        (item) => PUBLISHED_STATUSES.has(item.status) && matchesInquirySearch(item, q)
      )
      .sort(compareNewestFirst);
  }, [inquiries, searchQuery]);

  const visibleInquiries =
    mainTab === "INQUIRIES" ? filteredInquiries : supplyInquiries;

  const detailInquiry = useMemo(() => {
    return inquiries.find((item) => item.id === detailInquiryId) ?? null;
  }, [inquiries, detailInquiryId]);

  const closeDetail = useCallback(() => setDetailInquiryId(""), []);
  const handleUpdated = useCallback(() => {
    void loadData(true);
  }, [loadData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "Talepler" }]} />
      </div>

      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Inbox className="w-6 h-6 text-orange-500" />
            <span>Talepler</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Talebi açın, tedarikçilere sorun veya fiyat gönderin.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <CsvDownloadButton type="inquiries" />
        <button
          type="button"
          onClick={() => loadData(true)}
          disabled={refreshing}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs transition-colors cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 text-orange-500 ${
              refreshing ? "animate-spin" : ""
            }`}
          />
          <span>Yenile</span>
        </button>
        </div>
      </div>

      {/* Ana sekmeler: Talepler / Tedarik */}
      <div
        role="tablist"
        aria-label="Talep görünümü"
        className="flex w-full items-center gap-1 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          setMainTab((prev) => (prev === "INQUIRIES" ? "SUPPLY" : "INQUIRIES"));
        }}
      >
        {(
          [
            {
              key: "INQUIRIES",
              label: "Talepler",
              count: filteredInquiries.length,
              icon: Inbox,
            },
            {
              key: "SUPPLY",
              label: "Tedarik",
              count: supplyInquiries.length,
              icon: Truck,
            },
          ] as const
        ).map((tab) => {
          const active = mainTab === tab.key;
          const Icon = tab.icon;
          return (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active ? 0 : -1}
              onClick={() => setMainTab(tab.key)}
              className={`inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition-[background-color,color,transform] duration-150 active:scale-[0.98] cursor-pointer ${
                active ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                  active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      <section className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-500">Bekleyen talep</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-orange-700 mt-1">
            {kpis ? kpis.newInquiries + kpis.awaitingQuotes : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-500">Aktif sipariş</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-navy-900 mt-1">
            {kpis ? kpis.activeOrders : "—"}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-3 sm:p-4">
          <p className="text-xs font-semibold text-slate-500">Net kâr</p>
          <p className="text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-600 mt-1">
            {kpis ? formatTRY(kpis.totalNetProfit) : "—"}
          </p>
        </div>
      </section>

      {errorMsg && (
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800">
          {errorMsg}
        </div>
      )}

      {forbiddenInquiries ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-8 text-center shadow-xs">
          <FlaskConical className="w-10 h-10 text-orange-500 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-navy-900">
            Test Teknisyeni Görünümü
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Talepleri yalnızca operatör ve yönetici görebilir.
            Tezgâh test işlemleriniz için Test Laboratuvarı ekranına geçebilirsiniz.
          </p>
          <Link
            href="/admin/test-lab"
            className="mt-4 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-[background-color,transform] duration-150 active:scale-[0.97]"
          >
            <FlaskConical className="w-4 h-4" />
            <span>Test Laboratuvarına Git</span>
          </Link>
        </div>
      ) : (
        <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 border-b border-slate-200 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-bold text-navy-900 flex items-center gap-2">
                <Activity className="w-4 h-4 text-orange-500" />
                <span>
                  {mainTab === "INQUIRIES"
                    ? "Gelen talepler"
                    : "Tedarik aşamasında"}{" "}
                  ({visibleInquiries.length})
                </span>
              </h2>
              <span className="text-xs text-slate-500">
                {mainTab === "INQUIRIES"
                  ? "Detay için satıra dokunun"
                  : "Teklifler ve kabul edilen tedarikçi detayda"}
              </span>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Talep kodu, parça no, marka veya telefon ara..."
                className="w-full pl-9 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-50 focus:bg-white focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
              />
            </div>

            {/* Status Filter Tabs — yalnız Talepler sekmesinde */}
            {mainTab === "INQUIRIES" ? (
              <div className="flex flex-wrap gap-1.5">
                {FILTER_TABS.map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveTab(tab.key)}
                      className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                        active
                          ? "bg-navy-900 text-white"
                          : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Tedarikçilere yayınlanmış, fiyat teklifleri gelen ve tedarikçiyle
                anlaşılmış talepler; en yeni en üstte listelenir.
              </p>
            )}
          </div>

          {loading ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Talepler yükleniyor...
            </div>
          ) : visibleInquiries.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              {mainTab === "INQUIRIES"
                ? "Bu filtreye uygun talep bulunamadı."
                : "Tedarik aşamasında talep bulunamadı. Talepleri tedarikçilere yayınladığınızda burada listelenir."}
            </div>
          ) : (
            <>
              {/* Desktop table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50/70 text-[11px] uppercase tracking-wider text-slate-500">
                    <tr>
                      <th className="text-left font-semibold px-4 py-2.5">
                        Talep kodu
                      </th>
                      <th className="text-left font-semibold px-4 py-2.5">
                        Marka / Parça
                      </th>
                      <th className="text-left font-semibold px-4 py-2.5">
                        Müşteri
                      </th>
                      <th className="text-left font-semibold px-4 py-2.5">
                        Durum
                      </th>
                      <th className="text-right font-semibold px-4 py-2.5">
                        Teklif
                      </th>
                      {mainTab === "SUPPLY" && (
                        <th className="text-left font-semibold px-4 py-2.5">
                          Kabul edilen tedarikçi
                        </th>
                      )}
                      <th className="text-left font-semibold px-4 py-2.5">
                        Tarih
                      </th>
                      <th className="px-4 py-2.5">
                        <span className="sr-only">Detay</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {visibleInquiries.map((item) => {
                      const acceptedOffer =
                        mainTab === "SUPPLY" ? getAcceptedOffer(item) : null;
                      const lowestPrice =
                        mainTab === "SUPPLY" ? getLowestOfferPrice(item) : null;
                      return (
                      <tr
                        key={item.id}
                        onClick={() => setDetailInquiryId(item.id)}
                        className="hover:bg-slate-50 cursor-pointer"
                      >
                        <td className="px-4 py-3 font-mono text-xs font-bold text-navy-900 whitespace-nowrap">
                          {item.code}
                        </td>
                        <td className="px-4 py-3 min-w-0">
                          <p className="font-bold text-slate-900 truncate">
                            {item.brand || "Marka Belirsiz"}
                          </p>
                          <p className="text-xs text-slate-500 truncate">
                            {item.partCode || item.category}
                          </p>
                          <ServiceBadges inquiry={item} className="mt-1" />
                        </td>
                        <td className="px-4 py-3 min-w-0">
                          <p className="text-slate-900 truncate">
                            {item.customerName || "Müşteri"}
                          </p>
                          <p className="text-xs text-slate-500 font-mono truncate">
                            {item.customerPhone}
                          </p>
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-full border whitespace-nowrap ${getStatusPillClass(
                              item.status
                            )}`}
                          >
                            {INQUIRY_STATUS_LABELS[item.status] || item.status}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold tabular-nums ${
                              item.offers.length > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {item.offers.length}
                          </span>
                          {lowestPrice !== null && (
                            <p className="mt-1 text-[10px] font-semibold text-slate-500 tabular-nums">
                              {formatTRY(lowestPrice)}'den
                            </p>
                          )}
                        </td>
                        {mainTab === "SUPPLY" && (
                          <td className="px-4 py-3 min-w-0">
                            {acceptedOffer ? (
                              <span className="inline-flex max-w-[12rem] truncate rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-800">
                                {acceptedOffer.supplier.companyName}
                              </span>
                            ) : (
                              <span className="text-xs text-slate-400">
                                Henüz anlaşılmadı
                              </span>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(item.createdAt).toLocaleDateString("tr-TR")}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setDetailInquiryId(item.id);
                            }}
                            aria-label={`${item.code} talebinin detayını aç`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-navy-900 transition-colors active:scale-[0.97] cursor-pointer"
                          >
                            <span>Detay</span>
                            <ChevronRight className="w-3.5 h-3.5 text-orange-500" />
                          </button>
                        </td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile card list */}
              <ul className="md:hidden divide-y divide-slate-100">
                {visibleInquiries.map((item) => {
                  const acceptedOffer =
                    mainTab === "SUPPLY" ? getAcceptedOffer(item) : null;
                  const lowestPrice =
                    mainTab === "SUPPLY" ? getLowestOfferPrice(item) : null;
                  return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => setDetailInquiryId(item.id)}
                      className="w-full text-left p-4 hover:bg-slate-50 active:scale-[0.99] transition-[background-color,transform] duration-150 cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-xs font-bold text-navy-900">
                              {item.code}
                            </span>
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getStatusPillClass(
                                item.status
                              )}`}
                            >
                              {INQUIRY_STATUS_LABELS[item.status] ||
                                item.status}
                            </span>
                          </div>
                          <p className="text-sm font-bold text-slate-900 mt-1 truncate">
                            {item.brand || "Marka Belirsiz"}{" "}
                            {item.partCode ? `• ${item.partCode}` : ""}
                          </p>
                          <p className="text-xs text-slate-500 mt-0.5 truncate">
                            {item.customerName || "Müşteri"} •{" "}
                            {item.customerPhone}
                          </p>
                          <ServiceBadges inquiry={item} className="mt-1.5" />
                          <p className="text-[11px] text-slate-400 mt-1">
                            {new Date(item.createdAt).toLocaleString("tr-TR")}
                          </p>
                        </div>
                        <div className="shrink-0 flex flex-col items-end gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                              item.offers.length > 0
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-slate-100 text-slate-500"
                            }`}
                          >
                            {item.offers.length} Teklif
                          </span>
                          {lowestPrice !== null && (
                            <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                              {formatTRY(lowestPrice)}'den
                            </span>
                          )}
                          {acceptedOffer && (
                            <span className="inline-flex max-w-[11rem] truncate rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                              {acceptedOffer.supplier.companyName}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-navy-900">
                            Detay
                            <ChevronRight className="w-3.5 h-3.5 text-orange-500" />
                          </span>
                        </div>
                      </div>
                    </button>
                  </li>
                  );
                })}
              </ul>
            </>
          )}
        </section>
      )}

      {detailInquiry && (
        <InquiryDetailDialog
          inquiry={detailInquiry}
          onClose={closeDetail}
          onUpdated={handleUpdated}
        />
      )}

      {/* Bottom Strip: Recent Notification Logs */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <Bell className="w-4 h-4 text-orange-500" />
            <h3 className="text-sm font-bold text-navy-900">
              Son Bildirim Kayıtları (SMS / WhatsApp / Panel)
            </h3>
          </div>
          <span className="text-xs text-slate-500">
            Son {notifications.length} işlem
          </span>
        </div>

        {notifications.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Henüz bildirim kaydı bulunmuyor.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
            {notifications.map((log) => (
              <div
                key={log.id}
                className="px-5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <span
                    className={`shrink-0 px-2 py-0.5 rounded-md font-bold text-[10px] uppercase tracking-wider ${
                      log.channel === "WHATSAPP"
                        ? "bg-emerald-100 text-emerald-800"
                        : log.channel === "SMS"
                          ? "bg-orange-100 text-orange-800"
                          : "bg-navy-900/10 text-navy-900"
                    }`}
                  >
                    {log.channel}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-navy-900">
                        {log.recipient}
                      </span>
                      <span className="text-[11px] font-mono text-slate-500">
                        {log.template}
                      </span>
                    </div>
                    <p className="text-slate-600 mt-0.5 line-clamp-2">
                      <MessageSquare className="w-3 h-3 inline mr-1 text-slate-400" />
                      {log.message}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right text-[11px] text-slate-500 font-mono">
                  {new Date(log.createdAt).toLocaleString("tr-TR")}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
