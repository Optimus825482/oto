"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Bell,
  ClipboardList,
  History,
  Loader2,
  PackageCheck,
  RefreshCw,
  Send,
  Truck,
  User,
} from "lucide-react";
import RfqComparePanel, {
  type AdminInquiry,
} from "@/components/admin/RfqComparePanel";
import {
  BroadcastSection,
  ServiceBadges,
  getAcceptedOffer,
  getStatusPillClass,
} from "@/components/admin/inquiry/InquiryShared";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { INQUIRY_STATUS_LABELS, formatTRY } from "@/types/domain";

type TabKey =
  | "ozet"
  | "yayinlama"
  | "teklifler"
  | "musteri"
  | "siparis"
  | "bildirimler"
  | "gecmis";

interface NotificationRow {
  id: string;
  channel: string;
  recipient: string;
  template: string;
  message: string;
  status: string;
  errorMessage: string | null;
  createdAt: string;
}
interface PaymentRow {
  id: string;
  amount: number;
  provider: string;
  status: string;
  createdAt: string;
  expiresAt: string | null;
}
interface HistoryRow {
  id: string;
  action: string;
  entity: string;
  actorEmail: string | null;
  actorRole: string | null;
  createdAt: string;
}
type OrderDetail = {
  id: string;
  orderNo: string;
  status: string;
  paymentStatus: string;
  customerPrice: number;
  purchasePrice: number;
  shippingCost: number;
  netProfit: number;
  serviceFee: number;
  discount: number;
  deliveryAddress: string | null;
  inboundCargoCode: string | null;
  inboundTrackingNo: string | null;
  outboundCargoCode: string | null;
  outboundTrackingNo: string | null;
  invoiceNo: string | null;
  returnStatus: string | null;
  refundedAmount: number;
};
type DetailInquiry = AdminInquiry & {
  notifications: NotificationRow[];
  payments: PaymentRow[];
  order?: (AdminInquiry["order"] & Partial<OrderDetail>) | null;
};

const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString("tr-TR") : "—";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
        {label}
      </dt>
      <dd className="mt-0.5 text-sm font-medium text-slate-900 break-words">
        {children || "—"}
      </dd>
    </div>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
      <h3 className="text-sm font-bold text-navy-900 mb-3">{title}</h3>
      {children}
    </section>
  );
}

function InquiryDetail() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const tabParam = search.get("tab") as TabKey | null;

  const [inquiry, setInquiry] = useState<DetailInquiry | null>(null);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetch(`/api/admin/inquiries/${id}`, {
          cache: "no-store",
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(
            res.status === 404
              ? "Talep bulunamadı."
              : err.error || "Talep yüklenemedi."
          );
          return;
        }
        const data = await res.json();
        setInquiry(data.inquiry);
        setHistory(data.history ?? []);
        setError(null);
      } catch {
        setError("Bağlantı hatası oluştu.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id]
  );

  useEffect(() => {
    void load(false);
  }, [load]);
  useLiveRefresh(() => load(true));

  const onUpdated = useCallback(() => {
    void load(true);
  }, [load]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-8 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Talep yükleniyor...
      </div>
    );
  }
  if (error || !inquiry) {
    return (
      <div className="space-y-4">
        <AdminBackLink href="/admin/talepler" label="Talepler" />
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800">
          {error || "Talep bulunamadı."}
        </div>
      </div>
    );
  }

  const accepted = getAcceptedOffer(inquiry);
  const order = inquiry.order as (DetailInquiry["order"] & Partial<OrderDetail>) | null;
  const tabs: { key: TabKey; label: string; icon: React.ElementType; count?: number }[] = [
    { key: "ozet", label: "Özet", icon: ClipboardList },
    { key: "yayinlama", label: "Yayınlama", icon: Send },
    { key: "teklifler", label: "Gelen Teklifler", icon: Truck, count: inquiry.offers.length },
    { key: "musteri", label: "Müşteri", icon: User },
    { key: "siparis", label: "Sipariş & Ödeme", icon: PackageCheck },
    { key: "bildirimler", label: "Bildirimler", icon: Bell, count: inquiry.notifications.length },
    { key: "gecmis", label: "Geçmiş", icon: History, count: history.length },
  ];
  const active: TabKey = tabs.some((t) => t.key === tabParam)
    ? (tabParam as TabKey)
    : "ozet";
  const setTab = (key: TabKey) =>
    router.replace(`/admin/talepler/${id}?tab=${key}`, { scroll: false });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/talepler" label="Talepler" />
        <AdminBreadcrumb
          items={[
            { label: "Kontrol Paneli", href: "/admin" },
            { label: "Talepler", href: "/admin/talepler" },
            { label: inquiry.code },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold text-navy-900 flex flex-wrap items-center gap-2.5">
            <span className="font-mono">{inquiry.code}</span>
            <span
              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${getStatusPillClass(
                inquiry.status
              )}`}
            >
              {INQUIRY_STATUS_LABELS[inquiry.status] || inquiry.status}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {inquiry.brand || "Marka Belirsiz"}
            {inquiry.partCode ? ` • ${inquiry.partCode}` : ""} •{" "}
            {fmtDate(inquiry.createdAt)}
          </p>
          <ServiceBadges inquiry={inquiry} className="mt-2" />
        </div>
        <button
          type="button"
          onClick={() => load(true)}
          disabled={refreshing}
          className="self-start inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`} />
          <span>Yenile</span>
        </button>
      </div>

      <div
        role="tablist"
        aria-label="Talep detay sekmeleri"
        className="flex w-full items-center gap-1 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 shadow-2xs"
      >
        {tabs.map((t) => {
          const on = active === t.key;
          const Icon = t.icon;
          return (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={on}
              onClick={() => setTab(t.key)}
              className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
                on ? "bg-navy-900 text-white" : "text-slate-600 hover:bg-slate-100"
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{t.label}</span>
              {t.count !== undefined && (
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                    on ? "bg-white/15 text-white" : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {t.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {active === "ozet" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Parça bilgisi">
            <dl className="grid grid-cols-2 gap-3">
              <Field label="Marka">{inquiry.brand}</Field>
              <Field label="Parça no">{inquiry.partCode}</Field>
              <Field label="Kategori">{inquiry.category}</Field>
              <Field label="VIN">{inquiry.vin}</Field>
              <Field label="Stok">
                {inquiry.stock
                  ? `${inquiry.stock.quantity} adet (${inquiry.stock.condition})`
                  : "Stokta yok"}
              </Field>
              <Field label="Yayınlanma">{fmtDate(inquiry.broadcastedAt)}</Field>
            </dl>
            {inquiry.note && (
              <p className="mt-3 rounded-xl bg-slate-50 p-3 text-sm text-slate-700">
                {inquiry.note}
              </p>
            )}
          </Card>
          <Card title="Süreç durumu">
            <dl className="grid grid-cols-2 gap-3">
              <Field label="Gelen teklif">{String(inquiry.offers.length)}</Field>
              <Field label="Kabul edilen tedarikçi">
                {accepted?.supplier.companyName}
              </Field>
              <Field label="Müşteri fiyatı">
                {inquiry.customerOfferPrice != null
                  ? formatTRY(inquiry.customerOfferPrice)
                  : null}
              </Field>
              <Field label="Sipariş">
                {order ? (
                  <Link
                    href="/admin/siparisler"
                    className="text-orange-600 hover:underline font-mono"
                  >
                    {order.orderNo}
                  </Link>
                ) : null}
              </Field>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTab("yayinlama")}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-navy-900 hover:bg-slate-100 cursor-pointer"
              >
                Yayınlama
              </button>
              <button
                type="button"
                onClick={() => setTab("teklifler")}
                className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-navy-900 hover:bg-slate-100 cursor-pointer"
              >
                Teklifleri karşılaştır
              </button>
            </div>
          </Card>
        </div>
      )}

      {active === "yayinlama" && (
        <BroadcastSection key={inquiry.id} inquiry={inquiry} onPublished={onUpdated} />
      )}

      {active === "teklifler" && (
        <RfqComparePanel inquiry={inquiry} onUpdated={onUpdated} />
      )}

      {active === "musteri" && (
        <Card title="Müşteri bilgileri">
          <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Field label="Ad soyad">{inquiry.customerName}</Field>
            <Field label="Telefon">
              <a href={`tel:${inquiry.customerPhone}`} className="text-orange-600 hover:underline font-mono">
                {inquiry.customerPhone}
              </a>
            </Field>
            <Field label="E-posta">{inquiry.customerEmail}</Field>
            <Field label="Teslimat adresi">{order?.deliveryAddress}</Field>
          </dl>
        </Card>
      )}

      {active === "siparis" && (
        <div className="space-y-4">
          <Card title="Sipariş">
            {order ? (
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <Field label="Sipariş no">{order.orderNo}</Field>
                <Field label="Durum">{order.status}</Field>
                <Field label="Ödeme durumu">{order.paymentStatus}</Field>
                <Field label="Fatura no">{order.invoiceNo}</Field>
                <Field label="Müşteri fiyatı">
                  {order.customerPrice != null ? formatTRY(order.customerPrice) : null}
                </Field>
                <Field label="Alış fiyatı">
                  {order.purchasePrice != null ? formatTRY(order.purchasePrice) : null}
                </Field>
                <Field label="Kargo maliyeti">
                  {order.shippingCost != null ? formatTRY(order.shippingCost) : null}
                </Field>
                <Field label="Sipariş kârı">
                  {order.netProfit != null ? formatTRY(order.netProfit) : null}
                </Field>
                <Field label="Tedarikçiye kargo">
                  {[order.inboundCargoCode, order.inboundTrackingNo].filter(Boolean).join(" · ")}
                </Field>
                <Field label="Müşteriye kargo">
                  {[order.outboundCargoCode, order.outboundTrackingNo].filter(Boolean).join(" · ")}
                </Field>
                <Field label="İade">
                  {order.returnStatus
                    ? `${order.returnStatus}${
                        order.refundedAmount ? ` · ${formatTRY(order.refundedAmount)}` : ""
                      }`
                    : null}
                </Field>
              </dl>
            ) : (
              <p className="text-sm text-slate-500">Bu talep için henüz sipariş oluşmadı.</p>
            )}
          </Card>
          <Card title="Ödeme denemeleri">
            {inquiry.payments.length === 0 ? (
              <p className="text-sm text-slate-500">Ödeme kaydı yok.</p>
            ) : (
              <ul className="divide-y divide-slate-100 text-sm">
                {inquiry.payments.map((p) => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="font-semibold tabular-nums">{formatTRY(p.amount)}</span>
                    <span className="text-xs text-slate-500">{p.provider}</span>
                    <span className="text-xs font-bold">{p.status}</span>
                    <span className="text-xs text-slate-500">{fmtDate(p.createdAt)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      {active === "bildirimler" && (
        <Card title="Bu talebe ait bildirimler">
          {inquiry.notifications.length === 0 ? (
            <p className="text-sm text-slate-500">Bildirim kaydı yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {inquiry.notifications.map((n) => (
                <li key={n.id} className="py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="px-2 py-0.5 rounded-md bg-slate-100 font-bold text-[10px] uppercase">
                      {n.channel}
                    </span>
                    <span className="font-semibold text-navy-900">{n.recipient}</span>
                    <span className="font-mono text-slate-500">{n.template}</span>
                    <span
                      className={`font-bold ${
                        n.status === "FAILED" ? "text-rose-600" : "text-emerald-700"
                      }`}
                    >
                      {n.status}
                    </span>
                    <span className="ml-auto text-slate-500">{fmtDate(n.createdAt)}</span>
                  </div>
                  <p className="mt-1 text-slate-600">{n.message}</p>
                  {n.errorMessage && <p className="mt-1 text-rose-600">{n.errorMessage}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}

      {active === "gecmis" && (
        <Card title="İşlem geçmişi">
          {history.length === 0 ? (
            <p className="text-sm text-slate-500">Denetim kaydı yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center gap-2 py-2">
                  <span className="font-mono text-xs font-bold text-navy-900">{h.action}</span>
                  <span className="text-xs text-slate-500">{h.entity}</span>
                  <span className="text-xs text-slate-600">
                    {h.actorEmail ?? "sistem"}
                    {h.actorRole ? ` (${h.actorRole})` : ""}
                  </span>
                  <span className="ml-auto text-xs text-slate-500">{fmtDate(h.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      )}
    </div>
  );
}

export default function InquiryDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="p-8 text-sm text-slate-500">Talep yükleniyor...</div>
      }
    >
      <InquiryDetail />
    </Suspense>
  );
}
