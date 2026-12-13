"use client";

import React, { Suspense, useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  Loader2,
  PackageCheck,
  RefreshCw,
  Send,
  Wallet,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { formatTRY } from "@/types/domain";

type TabKey = "profil" | "teklifler" | "siparisler" | "cari";

interface SupplierDetail {
  id: string;
  companyName: string;
  city: string;
  district: string | null;
  taxNumber: string | null;
  ibanMasked: string | null;
  specialtyBrands: string[];
  rating: number;
  totalDelivered: number;
  defectCount: number;
  balance: number;
  isApproved: boolean;
  createdAt: string;
  user: { email: string; fullName: string; phone: string | null };
  offers: {
    id: string;
    inquiryId: string;
    purchasePrice: number;
    shippingDays: number;
    status: string;
    createdAt: string;
    inquiry: { code: string; brand: string | null; partCode: string | null };
  }[];
  orders: {
    id: string;
    orderNo: string;
    status: string;
    paymentStatus: string;
    purchasePrice: number;
    createdAt: string;
    inquiry: { id: string; code: string; brand: string | null; partCode: string | null };
  }[];
  ledgerEntries: {
    id: string;
    type: string;
    amount: number;
    description: string;
    status: string;
    createdAt: string;
  }[];
}

const OFFER_LABELS: Record<string, string> = {
  PENDING: "Bekliyor",
  ACCEPTED: "Kabul edildi",
  REJECTED: "Reddedildi",
};
const LEDGER_LABELS: Record<string, string> = {
  CREDIT_EARNED: "Hakediş",
  PAYOUT_PAID: "Ödeme",
  DEDUCTION_DEFECT: "Arıza kesintisi",
};
const fmtDate = (v: string) => new Date(v).toLocaleString("tr-TR");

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

function Box({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
      <h3 className="text-sm font-bold text-navy-900 mb-3">{title}</h3>
      {children}
    </section>
  );
}

function SupplierDetailView() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const search = useSearchParams();
  const tabParam = search.get("tab") as TabKey | null;
  const [sup, setSup] = useState<SupplierDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (manual = false) => {
      if (manual) setRefreshing(true);
      try {
        const res = await fetch(`/api/admin/suppliers/${id}`, { cache: "no-store" });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setError(err.error || "Tedarikçi yüklenemedi.");
          return;
        }
        setSup((await res.json()).supplier);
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

  if (loading) {
    return (
      <div className="flex items-center gap-2 p-8 text-sm text-slate-500">
        <Loader2 className="w-4 h-4 animate-spin" /> Tedarikçi yükleniyor...
      </div>
    );
  }
  if (error || !sup) {
    return (
      <div className="space-y-4">
        <AdminBackLink href="/admin/tedarikciler" label="Tedarikçiler" />
        <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800">
          {error || "Tedarikçi bulunamadı."}
        </div>
      </div>
    );
  }

  const tabs: { key: TabKey; label: string; icon: React.ElementType; count?: number }[] = [
    { key: "profil", label: "Profil", icon: Building2 },
    { key: "teklifler", label: "Teklifler", icon: Send, count: sup.offers.length },
    { key: "siparisler", label: "Siparişler", icon: PackageCheck, count: sup.orders.length },
    { key: "cari", label: "Cari", icon: Wallet, count: sup.ledgerEntries.length },
  ];
  const active: TabKey = tabs.some((t) => t.key === tabParam) ? (tabParam as TabKey) : "profil";
  const setTab = (key: TabKey) =>
    router.replace(`/admin/tedarikciler/${id}?tab=${key}`, { scroll: false });
  const accepted = sup.offers.filter((o) => o.status === "ACCEPTED").length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/tedarikciler" label="Tedarikçiler" />
        <AdminBreadcrumb
          items={[
            { label: "Kontrol Paneli", href: "/admin" },
            { label: "Tedarikçiler", href: "/admin/tedarikciler" },
            { label: sup.companyName },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex flex-wrap items-center gap-2.5">
            <Building2 className="w-6 h-6 text-orange-500" />
            <span>{sup.companyName}</span>
            <span
              className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                sup.isApproved ? "bg-emerald-100 text-emerald-800" : "bg-slate-200 text-slate-600"
              }`}
            >
              {sup.isApproved ? "Onaylı" : "Pasif"}
            </span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {sup.city}
            {sup.district ? ` / ${sup.district}` : ""} • Puan {sup.rating.toFixed(1)} • Bakiye{" "}
            <span className="font-bold tabular-nums">{formatTRY(sup.balance)}</span>
          </p>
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
        aria-label="Tedarikçi detay sekmeleri"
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

      {active === "profil" && (
        <div className="grid gap-4 lg:grid-cols-2">
          <Box title="Firma ve yetkili">
            <dl className="grid grid-cols-2 gap-3">
              <Field label="Yetkili">{sup.user.fullName}</Field>
              <Field label="Telefon">{sup.user.phone}</Field>
              <Field label="E-posta">{sup.user.email}</Field>
              <Field label="Vergi no">{sup.taxNumber}</Field>
              <Field label="IBAN">{sup.ibanMasked}</Field>
              <Field label="Kayıt">{fmtDate(sup.createdAt)}</Field>
              <Field label="Uzman markalar">{sup.specialtyBrands.join(", ")}</Field>
            </dl>
          </Box>
          <Box title="Performans">
            <dl className="grid grid-cols-2 gap-3">
              <Field label="Teslim edilen">{String(sup.totalDelivered)}</Field>
              <Field label="Arıza sayısı">{String(sup.defectCount)}</Field>
              <Field label="Verilen teklif">{String(sup.offers.length)}</Field>
              <Field label="Kabul edilen teklif">{String(accepted)}</Field>
              <Field label="Sipariş">{String(sup.orders.length)}</Field>
              <Field label="Güncel bakiye">{formatTRY(sup.balance)}</Field>
            </dl>
          </Box>
        </div>
      )}

      {active === "teklifler" && (
        <Box title="Son teklifler">
          {sup.offers.length === 0 ? (
            <p className="text-sm text-slate-500">Teklif yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {sup.offers.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <Link
                    href={`/admin/talepler/${o.inquiryId}?tab=teklifler`}
                    className="font-mono text-xs font-bold text-orange-600 hover:underline"
                  >
                    {o.inquiry.code}
                  </Link>
                  <span className="text-slate-700">
                    {o.inquiry.brand || "Marka Belirsiz"}
                    {o.inquiry.partCode ? ` • ${o.inquiry.partCode}` : ""}
                  </span>
                  <span className="font-semibold tabular-nums">{formatTRY(o.purchasePrice)}</span>
                  <span className="text-xs text-slate-500">{o.shippingDays} gün</span>
                  <span className="text-xs font-bold">{OFFER_LABELS[o.status] ?? o.status}</span>
                  <span className="ml-auto text-xs text-slate-500">{fmtDate(o.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Box>
      )}

      {active === "siparisler" && (
        <Box title="Son siparişler">
          {sup.orders.length === 0 ? (
            <p className="text-sm text-slate-500">Sipariş yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {sup.orders.map((o) => (
                <li key={o.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="font-mono text-xs font-bold text-navy-900">{o.orderNo}</span>
                  <Link
                    href={`/admin/talepler/${o.inquiry.id}?tab=siparis`}
                    className="font-mono text-xs text-orange-600 hover:underline"
                  >
                    {o.inquiry.code}
                  </Link>
                  <span className="text-slate-700">
                    {o.inquiry.brand || "Marka Belirsiz"}
                    {o.inquiry.partCode ? ` • ${o.inquiry.partCode}` : ""}
                  </span>
                  <span className="font-semibold tabular-nums">{formatTRY(o.purchasePrice)}</span>
                  <span className="text-xs font-bold">{o.status}</span>
                  <span className="ml-auto text-xs text-slate-500">{fmtDate(o.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Box>
      )}

      {active === "cari" && (
        <Box title="Cari hareketler">
          <p className="mb-3 text-sm">
            Güncel bakiye: <b className="tabular-nums">{formatTRY(sup.balance)}</b>{" "}
            <Link href="/admin/muhasebe" className="ml-2 text-orange-600 hover:underline text-xs">
              Ön Muhasebe'de öde
            </Link>
          </p>
          {sup.ledgerEntries.length === 0 ? (
            <p className="text-sm text-slate-500">Cari hareket yok.</p>
          ) : (
            <ul className="divide-y divide-slate-100 text-sm">
              {sup.ledgerEntries.map((l) => (
                <li key={l.id} className="flex flex-wrap items-center gap-3 py-2.5">
                  <span className="text-xs font-bold">{LEDGER_LABELS[l.type] ?? l.type}</span>
                  <span
                    className={`font-semibold tabular-nums ${
                      l.type === "CREDIT_EARNED" ? "text-emerald-700" : "text-rose-600"
                    }`}
                  >
                    {formatTRY(l.amount)}
                  </span>
                  <span className="text-slate-600">{l.description}</span>
                  <span className="text-xs text-slate-500">
                    {l.status === "SETTLED" ? "Kapandı" : "Bekliyor"}
                  </span>
                  <span className="ml-auto text-xs text-slate-500">{fmtDate(l.createdAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Box>
      )}
    </div>
  );
}

export default function SupplierDetailPage() {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-slate-500">Tedarikçi yükleniyor...</div>}>
      <SupplierDetailView />
    </Suspense>
  );
}
