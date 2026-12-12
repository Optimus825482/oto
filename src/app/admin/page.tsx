"use client";

import React, { useEffect, useState } from "react";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  BarChart3,
  Building2,
  Calculator,
  Clock3,
  ExternalLink,
  FlaskConical,
  Inbox,
  Loader2,
  MessageSquare,
  PackageCheck,
  Store,
  Wallet,
} from "lucide-react";
import { INQUIRY_STATUS_LABELS } from "@/types/domain";
import dynamic from "next/dynamic";
import { toast } from "sonner";

interface OverviewData {
  kpis: {
    newInquiries: number;
    activeOrders: number;
    awaitingQuotes: number;
    inTestLab: number;
    products: number;
    activeProducts: number;
    suppliers: number;
    pendingInvoices: number;
    revenue: number;
    netProfit: number;
    pageViews7d: number;
    productClicks7d: number;
    liveVisitors: number;
    todayUnique: number;
  };
  recentInquiries: {
    code: string;
    partCode: string | null;
    brand: string | null;
    status: string;
    createdAt: string;
  }[];
  recentNotifications: {
    id: string;
    channel: string;
    template: string;
    recipient: string;
    createdAt: string;
  }[];
  trend: { date: string; pageViews: number; inquiries: number }[];
}

interface AdminUser {
  fullName?: string;
  email: string;
  role: string;
}

const AdminTrendChart = dynamic(
  () => import("@/components/admin/AdminTrendChart").then((mod) => mod.AdminTrendChart),
  {
    ssr: false,
    loading: () => (
      <div className="mt-4 h-56 w-full animate-pulse rounded-xl bg-slate-100 motion-reduce:animate-none" />
    ),
  }
);

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Sistem Yöneticisi",
  OPERATOR: "Operasyon Uzmanı",
  TECHNICIAN: "Test Teknisyeni",
};

const CHANNEL_LABELS: Record<string, string> = {
  SMS: "SMS",
  WHATSAPP: "WhatsApp",
  PANEL: "Panel",
};

function formatDateTime(iso: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export default function AdminHomePage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [user, setUser] = useState<AdminUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadOverview(silent = false) {
    if (!silent) setLoading(true);
    try {
      const res = await fetch("/api/admin/overview", { cache: "no-store" });
      const overview = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(overview.error || "Panel verileri yüklenemedi.");
        return;
      }
      setData(overview);
      setError(null);
    } catch {
      if (silent) {
        toast.error("Panel verileri güncellenemedi");
      } else {
        setError("Sunucu ile bağlantı kurulamadı.");
      }
    } finally {
      if (!silent) setLoading(false);
    }
  }

  useEffect(() => {
    loadOverview();
    fetch("/api/auth/me", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((me) => {
        if (me?.user) setUser(me.user);
      })
      .catch(() => {});
  }, []);

  // Metrikler otomatik tazelenir: SSE olayları + 30 sn yoklama.
  useLiveRefresh(() => loadOverview(true));

  const today = new Intl.DateTimeFormat("tr-TR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date());

  const kpis = data?.kpis;

  const modules = [
    {
      href: "/admin/ayarlar",
      icon: Wallet,
      title: "Sistem Ayarları",
      desc: "Firma bilgileri, SMS/WhatsApp, kargo ve VIN API entegrasyonları.",
      links: [
        { href: "/admin/ayarlar", label: "Entegrasyonlar" },
        { href: "/admin/firma", label: "Firma Bilgileri" },
      ],
      badge: null,
    },
    {
      href: "/admin/urunler",
      icon: Store,
      title: "İçerik Yönetimi",
      desc: "Vitrin ürünleri, stok kayıtları, parça arşivi ve sayfa metinleri.",
      links: [
        { href: "/admin/urunler", label: "Ürün & Stok" },
        { href: "/admin/arsiv", label: "Parça Arşivi" },
        { href: "/admin/icerik/sayfalar", label: "Sayfa İçerikleri" },
      ],
      badge: kpis ? `${kpis.activeProducts} aktif ürün` : null,
    },
    {
      href: "/admin/talepler",
      icon: Inbox,
      title: "Talep & Tedarik",
      desc: "Gelen talepler, siparişler, test laboratuvarı ve tedarikçi ağı.",
      links: [
        { href: "/admin/talepler", label: "Talepler" },
        { href: "/admin/siparisler", label: "Siparişler" },
        { href: "/admin/test-lab", label: "Test Lab" },
        { href: "/admin/tedarikciler", label: "Tedarikçiler" },
      ],
      badge: kpis ? `${kpis.newInquiries} yeni talep` : null,
    },
    {
      href: "/admin/muhasebe",
      icon: Calculator,
      title: "Ön Muhasebe",
      desc: "Tedarikçi cari hesapları, hakediş ödemeleri ve e-fatura kesimi.",
      links: [
        { href: "/admin/muhasebe", label: "Muhasebe & E-Fatura" },
      ],
      badge: kpis ? `${kpis.pendingInvoices} bekleyen fatura` : null,
    },
    {
      href: "/admin/analytics",
      icon: BarChart3,
      title: "Analytics & SEO",
      desc: "Ziyaretçi ilgisi, ısı haritası, rakip takip ve SEO denetimi.",
      links: [
        { href: "/admin/analytics", label: "Genel Bakış" },
        { href: "/admin/analytics/isi-haritasi", label: "Isı Haritası" },
        { href: "/admin/analytics/rakipler", label: "Rakip Takip" },
        { href: "/admin/analytics/seo-denetimi", label: "SEO Denetimi" },
      ],
      badge: kpis ? `${kpis.pageViews7d} ziyaret (7g)` : null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900">
            Kontrol Paneli
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {user
              ? `Hoş geldin ${user.fullName || user.email} · ${
                  ROLE_LABELS[user.role] || user.role
                }`
              : "Operasyon merkezine genel bakış"}
            {" · "}
            {today}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href="/"
            target="_blank"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-navy-900 transition-colors hover:bg-slate-50"
          >
            <ExternalLink className="h-4 w-4" />
            Siteyi Aç
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-700">
            <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse motion-reduce:animate-none" />
            Canlı güncelleniyor
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {loading && !data ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, index) => (
            <div
              key={index}
              className="h-28 animate-pulse rounded-2xl border border-slate-200 bg-white motion-reduce:animate-none"
            />
          ))}
        </div>
      ) : kpis ? (
        <>
          {/* Ana metrikler */}
          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "Yeni Talepler",
                value: kpis.newInquiries,
                hint: `${kpis.awaitingQuotes} teklif bekliyor`,
                href: "/admin/talepler",
                icon: Inbox,
              },
              {
                label: "Aktif Siparişler",
                value: kpis.activeOrders,
                hint: `${kpis.inTestLab} testte`,
                href: "/admin/siparisler",
                icon: PackageCheck,
              },
              {
                label: "Vitrin Ürünleri",
                value: kpis.activeProducts,
                hint: `${kpis.products} toplam kayıt`,
                href: "/admin/urunler",
                icon: Store,
              },
              {
                label: "Anlık Ziyaretçi",
                value: kpis.liveVisitors,
                hint: `Bugün tekil: ${kpis.todayUnique}`,
                href: "/admin/analytics",
                icon: BarChart3,
              },
            ].map((card) => {
              const Icon = card.icon;
              return (
                <Link
                  key={card.label}
                  href={card.href}
                  className="group relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-orange-300 hover:shadow-md active:scale-[0.99]"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {card.label}
                    </span>
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-50 text-orange-600 ring-1 ring-orange-100">
                      <Icon className="h-4 w-4" />
                    </span>
                  </div>
                  <p className="mt-2 text-3xl font-extrabold leading-none text-navy-900 tabular-nums">
                    {card.value}
                  </p>
                  <p className="mt-1.5 flex items-center gap-1 text-[11px] font-medium text-slate-500">
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {card.hint}
                  </p>
                  <span className="pointer-events-none absolute inset-x-0 bottom-0 h-0.5 bg-gradient-to-r from-orange-500/70 to-transparent" />
                </Link>
              );
            })}
          </section>

          {/* 7 günlük trend */}
          {data.trend.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold text-navy-900">
                    Son 7 Gün
                  </h2>
                  <p className="text-xs text-slate-500">
                    Sayfa görüntüleme ve yeni talep trendi
                  </p>
                </div>
                <div className="flex items-center gap-4 text-[11px] font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-orange-500" />
                    Görüntüleme
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2 w-2 rounded-full bg-navy-900" />
                    Talep
                  </span>
                </div>
              </div>
              <AdminTrendChart trend={data.trend} />
            </section>
          )}

          {/* Modül kartları */}
          <section>
            <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-slate-500">
              Modüller
            </h2>
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
              {modules.map((module) => {
                const Icon = module.icon;
                return (
                  <article
                    key={module.title}
                    className="group flex h-full flex-col rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs transition-[border-color,box-shadow,transform] duration-150 hover:-translate-y-0.5 hover:border-navy-300 hover:shadow-md"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-navy-900 to-navy-700 text-orange-400 ring-1 ring-white/10 shadow-sm">
                          <Icon className="h-5 w-5" />
                        </span>
                        <div>
                          <h3 className="text-sm font-extrabold text-navy-900">
                            {module.title}
                          </h3>
                          {module.badge && (
                            <span className="mt-1 inline-flex rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                              {module.badge}
                            </span>
                          )}
                        </div>
                      </div>
                      <Link
                        href={module.href}
                        aria-label={`${module.title} modülüne git`}
                        className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-navy-900"
                      >
                        <ArrowRight className="h-4 w-4" />
                      </Link>
                    </div>
                    <p className="mt-3 text-xs leading-relaxed text-slate-600">
                      {module.desc}
                    </p>
                    <div className="mt-auto flex flex-wrap gap-1.5 pt-4">
                      {module.links.map((link) => (
                        <Link
                          key={link.href}
                          href={link.href}
                          className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition-colors hover:border-orange-400 hover:text-navy-900"
                        >
                          {link.label}
                        </Link>
                      ))}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* Son hareketler */}
          <section className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <Activity className="h-4 w-4 text-orange-600" />
                  Son Talepler
                </h2>
                <Link
                  href="/admin/talepler"
                  className="text-xs font-semibold text-slate-500 hover:text-navy-900"
                >
                  Tümü
                </Link>
              </div>
              {data.recentInquiries.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  Henüz talep yok.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentInquiries.map((inquiry) => (
                    <li key={inquiry.code}>
                      <Link
                        href={`/takip/${inquiry.code}`}
                        target="_blank"
                        className="flex items-center justify-between gap-3 px-5 py-3 transition-colors hover:bg-slate-50"
                      >
                        <div className="min-w-0">
                          <p className="font-mono text-xs font-bold text-navy-900">
                            {inquiry.code}
                          </p>
                          <p className="truncate text-xs text-slate-600">
                            {inquiry.brand || "Marka belirsiz"} •{" "}
                            {inquiry.partCode || "Parça kodu yok"}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                            {INQUIRY_STATUS_LABELS[inquiry.status] ??
                              inquiry.status}
                          </span>
                          <p className="mt-1 text-[10px] text-slate-400">
                            {formatDateTime(inquiry.createdAt)}
                          </p>
                        </div>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
                  <MessageSquare className="h-4 w-4 text-orange-600" />
                  Son Bildirimler
                </h2>
              </div>
              {data.recentNotifications.length === 0 ? (
                <p className="px-5 py-8 text-center text-sm text-slate-500">
                  Bildirim kaydı yok.
                </p>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {data.recentNotifications.map((notification) => (
                    <li
                      key={notification.id}
                      className="flex items-center justify-between gap-3 px-5 py-3"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-navy-900">
                          {notification.template}
                        </p>
                        <p className="truncate text-xs text-slate-600">
                          {notification.recipient}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="inline-flex rounded-full border border-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                          {CHANNEL_LABELS[notification.channel] ??
                            notification.channel}
                        </span>
                        <p className="mt-1 text-[10px] text-slate-400">
                          {formatDateTime(notification.createdAt)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </>
      ) : null}
    </div>
  );
}
