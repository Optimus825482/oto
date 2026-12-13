"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  CheckCircle2,
  Eye,
  ExternalLink,
  FileText,
  Flame,
  Globe2,
  KeyRound,
  ListChecks,
  Loader2,
  MessageSquare,
  MousePointerClick,
  Package,
  PackageCheck,
  PlugZap,
  RefreshCw,
  Save,
  Search,
  ShoppingCart,
  Users,
  type LucideIcon,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface SeoSettings {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  gaMeasurementId: string;
  searchConsoleVerification: string;
}

interface AnalyticsSummary {
  products: number;
  activeProducts: number;
  inquiries: number;
  orders: number;
  deliveredOrders: number;
}

interface Feedback {
  type: "success" | "error";
  text: string;
}

interface InsightsTotals {
  pageViews: number;
  uniqueSessions: number;
  clicks: number;
  productClicks: number;
  inquiryStarts: number;
  inquiries: number;
}

interface InsightsDaily {
  date: string;
  pageViews: number;
  productClicks: number;
  inquiries: number;
}

interface InsightsData {
  totals: InsightsTotals;
  daily: InsightsDaily[];
  topPages: { path: string; views: number }[];
  topProducts: { label: string; clicks: number }[];
  referrers: { host: string; views: number }[];
  devices: { device: string; views: number }[];
  funnel: { step: string; count: number }[];
  heatmap: { x: number; y: number; count: number }[];
  topElements: { label: string; count: number }[];
  paths: string[];
}

interface GrowthTools {
  clarityProjectId: string;
  pagespeedApiKey: string;
  serpApiKey: string;
  analyticsRetentionDays: number;
}

interface LabeledCount {
  label: string;
  value: number;
}

const EMPTY_SEO: SeoSettings = {
  seoTitle: "",
  seoDescription: "",
  seoKeywords: "",
  gaMeasurementId: "",
  searchConsoleVerification: "",
};

const GA_ID_PATTERN = /^G-[A-Z0-9]+$/i;

const KPI_CARDS: {
  key: keyof AnalyticsSummary;
  label: string;
  icon: LucideIcon;
  iconClass: string;
  valueClass: string;
}[] = [
  {
    key: "products",
    label: "Toplam Ürün",
    icon: Package,
    iconClass: "bg-navy-950 text-orange-400",
    valueClass: "text-navy-900",
  },
  {
    key: "activeProducts",
    label: "Aktif Ürün",
    icon: PackageCheck,
    iconClass: "bg-emerald-50 text-emerald-600",
    valueClass: "text-emerald-600",
  },
  {
    key: "inquiries",
    label: "Talep",
    icon: MessageSquare,
    iconClass: "bg-sky-50 text-sky-600",
    valueClass: "text-sky-700",
  },
  {
    key: "orders",
    label: "Sipariş",
    icon: ShoppingCart,
    iconClass: "bg-orange-50 text-orange-600",
    valueClass: "text-orange-700",
  },
  {
    key: "deliveredOrders",
    label: "Teslim Edilen",
    icon: CheckCircle2,
    iconClass: "bg-indigo-50 text-indigo-600",
    valueClass: "text-indigo-700",
  },
];

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 disabled:bg-slate-50 disabled:text-slate-500";

function formatNumber(value: number) {
  return new Intl.NumberFormat("tr-TR").format(value);
}

function formatPercent(value: number) {
  return `%${new Intl.NumberFormat("tr-TR", {
    maximumFractionDigits: 1,
  }).format(value)}`;
}

const INSIGHT_CARDS: {
  key: keyof InsightsTotals;
  label: string;
  icon: LucideIcon;
  iconClass: string;
  valueClass: string;
}[] = [
  {
    key: "pageViews",
    label: "Sayfa Görüntüleme",
    icon: Eye,
    iconClass: "bg-navy-950 text-orange-400",
    valueClass: "text-navy-900",
  },
  {
    key: "uniqueSessions",
    label: "Tekil Oturum",
    icon: Users,
    iconClass: "bg-indigo-50 text-indigo-600",
    valueClass: "text-indigo-700",
  },
  {
    key: "clicks",
    label: "Tıklama",
    icon: MousePointerClick,
    iconClass: "bg-amber-50 text-amber-600",
    valueClass: "text-amber-700",
  },
  {
    key: "productClicks",
    label: "Ürün İnceleme",
    icon: Package,
    iconClass: "bg-orange-50 text-orange-600",
    valueClass: "text-orange-700",
  },
  {
    key: "inquiryStarts",
    label: "Talep Başlatma",
    icon: MessageSquare,
    iconClass: "bg-sky-50 text-sky-600",
    valueClass: "text-sky-700",
  },
  {
    key: "inquiries",
    label: "Talep Oluşturma",
    icon: CheckCircle2,
    iconClass: "bg-emerald-50 text-emerald-600",
    valueClass: "text-emerald-700",
  },
];

function RankTable({
  title,
  itemLabel,
  emptyText,
  rows,
}: {
  title: string;
  itemLabel: string;
  emptyText: string;
  rows: LabeledCount[];
}) {
  const total = rows.reduce((acc, row) => acc + row.value, 0);

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
      <h3 className="text-sm font-bold text-navy-900">{title}</h3>
      {rows.length === 0 ? (
        <p className="mt-3 text-xs text-slate-500">{emptyText}</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="mt-3 w-full text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                <th className="pb-2 pr-2 text-left font-semibold">
                  {itemLabel}
                </th>
                <th className="pb-2 pl-2 text-right font-semibold">Adet</th>
                <th className="pb-2 pl-2 text-right font-semibold">Pay</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.map((row, index) => (
                <tr key={`${row.label}-${index}`}>
                  <td className="py-2 pr-2 font-medium text-slate-700">
                    <span
                      className="block max-w-[10rem] truncate"
                      title={row.label}
                    >
                      {row.label}
                    </span>
                  </td>
                  <td className="py-2 pl-2 text-right font-bold tabular-nums text-navy-900">
                    {formatNumber(row.value)}
                  </td>
                  <td className="py-2 pl-2 text-right tabular-nums text-slate-500">
                    {total > 0
                      ? formatPercent((row.value / total) * 100)
                      : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export default function AdminAnalyticsPage() {
  const [seo, setSeo] = useState<SeoSettings>(EMPTY_SEO);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const [insightDays, setInsightDays] = useState<7 | 30>(7);
  const [insights, setInsights] = useState<InsightsData | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(true);
  const [insightsError, setInsightsError] = useState<string | null>(null);

  const [tools, setTools] = useState<GrowthTools | null>(null);
  const [toolsLoading, setToolsLoading] = useState(true);
  const [toolsSaving, setToolsSaving] = useState(false);
  const [toolsFeedback, setToolsFeedback] = useState<Feedback | null>(null);

  const loadData = useCallback(async (isManualRefresh = false) => {
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/analytics", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Analytics verileri yüklenemedi.",
        });
        return;
      }
      setSeo(data.seo ?? EMPTY_SEO);
      setSummary(data.summary ?? null);
    } catch {
      setFeedback({
        type: "error",
        text: "Analytics verileri yüklenirken bağlantı hatası oluştu.",
      });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadInsights = useCallback(async () => {
    setInsightsLoading(true);
    setInsightsError(null);

    try {
      const res = await fetch(
        `/api/admin/analytics/insights?days=${insightDays}`,
        { cache: "no-store" }
      );
      const data = await res.json();
      if (!res.ok) {
        setInsightsError(data.error || "Ziyaretçi verileri yüklenemedi.");
        return;
      }
      setInsights(data as InsightsData);
    } catch {
      setInsightsError(
        "Ziyaretçi verileri yüklenirken bağlantı hatası oluştu."
      );
    } finally {
      setInsightsLoading(false);
    }
  }, [insightDays]);

  useEffect(() => {
    void loadInsights();
  }, [loadInsights]);

  const loadTools = useCallback(async () => {
    setToolsLoading(true);
    setToolsFeedback(null);

    try {
      const res = await fetch("/api/admin/analytics/tools", {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setToolsFeedback({
          type: "error",
          text: data.error || "Araç entegrasyonları yüklenemedi.",
        });
        return;
      }
      setTools((data.tools as GrowthTools) ?? null);
    } catch {
      setToolsFeedback({
        type: "error",
        text: "Araç entegrasyonları yüklenirken bağlantı hatası oluştu.",
      });
    } finally {
      setToolsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadTools();
  }, [loadTools]);

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/admin/analytics", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(seo),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "SEO ayarları kaydedilemedi.",
        });
        return;
      }
      if (data.seo) setSeo(data.seo);
      setFeedback({
        type: "success",
        text: "SEO ayarları kaydedildi. Meta etiketleri site başlığına uygulanır.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "SEO ayarları kaydedilirken bağlantı hatası oluştu.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleToolsSave(e: React.FormEvent) {
    e.preventDefault();
    if (!tools) return;
    setToolsSaving(true);
    setToolsFeedback(null);

    try {
      const res = await fetch("/api/admin/analytics/tools", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          clarityProjectId: tools.clarityProjectId,
          pagespeedApiKey: tools.pagespeedApiKey,
          serpApiKey: tools.serpApiKey,
          analyticsRetentionDays: tools.analyticsRetentionDays,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setToolsFeedback({
          type: "error",
          text: data.error || "Araç entegrasyonları kaydedilemedi.",
        });
        return;
      }
      if (data.tools) setTools(data.tools as GrowthTools);
      setToolsFeedback({
        type: "success",
        text: "Araç entegrasyonları kaydedildi.",
      });
    } catch {
      setToolsFeedback({
        type: "error",
        text: "Araç entegrasyonları kaydedilirken bağlantı hatası oluştu.",
      });
    } finally {
      setToolsSaving(false);
    }
  }

  function handleRefresh() {
    void loadData(true);
    void loadInsights();
    void loadTools();
  }

  const gaConnected = GA_ID_PATTERN.test(seo.gaMeasurementId.trim());
  const dataReady = !loading && summary !== null;
  const hasAnalytics = insights
    ? insights.totals.pageViews +
        insights.totals.clicks +
        insights.totals.productClicks +
        insights.totals.inquiryStarts +
        insights.totals.inquiries >
      0
    : false;
  const dailyMax = Math.max(
    1,
    ...(insights?.daily ?? []).map((day) =>
      Math.max(day.pageViews, day.productClicks, day.inquiries)
    )
  );
  const toolsDisabled = toolsLoading || toolsSaving || !tools;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb
          items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "Analytics & SEO" }]}
        />
      </div>
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <BarChart3 className="w-6 h-6 text-orange-500" />
            <span>Genel Bakış</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ziyaretçi ilgisi, huni ve SEO performansına genel bakış.
          </p>
        </div>
        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading || refreshing || insightsLoading || toolsLoading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-navy-900 hover:bg-slate-50 transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw
            className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
          />
          Yenile
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-sm font-medium ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5">
        {KPI_CARDS.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.key}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
            >
              <div className="flex items-center gap-2.5">
                <span
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
                >
                  <Icon className="w-5 h-5" />
                </span>
                <span className="text-xs font-semibold text-slate-600 leading-tight">
                  {card.label}
                </span>
              </div>
              <p
                className={`mt-3 text-2xl font-extrabold tabular-nums ${card.valueClass}`}
              >
                {loading || !summary ? "—" : formatNumber(summary[card.key])}
              </p>
            </div>
          );
        })}
      </section>

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="xl:col-span-2 bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
        >
          <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-navy-900">SEO Ayarları</h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Meta etiketleri ve arama motoru doğrulama bilgileri.
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs font-semibold shrink-0 ${
                gaConnected
                  ? "bg-emerald-50 border-emerald-200 text-emerald-700"
                  : "bg-slate-100 border-slate-200 text-slate-600"
              }`}
            >
              {gaConnected ? (
                <CheckCircle2 className="w-4 h-4" />
              ) : (
                <AlertCircle className="w-4 h-4" />
              )}
              {gaConnected
                ? "Google Analytics bağlı"
                : "Google Analytics bağlı değil"}
            </span>
          </div>

          <div className="p-6 space-y-5">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="seoTitle"
                  className="text-sm font-semibold text-navy-900"
                >
                  Meta Başlık
                </label>
                <span
                  className={`text-xs tabular-nums ${
                    seo.seoTitle.length > 70
                      ? "text-rose-600 font-semibold"
                      : "text-slate-500"
                  }`}
                >
                  {seo.seoTitle.length}/70
                </span>
              </div>
              <input
                id="seoTitle"
                type="text"
                maxLength={70}
                value={seo.seoTitle}
                disabled={!dataReady || saving}
                onChange={(e) =>
                  setSeo((prev) => ({ ...prev, seoTitle: e.target.value }))
                }
                placeholder="OtoBeyinPazari.com — Test Garantili Oto Beyin Platformu"
                className={inputClass}
              />
              <p className="text-xs text-slate-500">
                Google arama sonuçlarında görünen site başlığı.
              </p>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="seoDescription"
                  className="text-sm font-semibold text-navy-900"
                >
                  Meta Açıklama
                </label>
                <span
                  className={`text-xs tabular-nums ${
                    seo.seoDescription.length > 160
                      ? "text-rose-600 font-semibold"
                      : "text-slate-500"
                  }`}
                >
                  {seo.seoDescription.length}/160
                </span>
              </div>
              <textarea
                id="seoDescription"
                rows={3}
                maxLength={160}
                value={seo.seoDescription}
                disabled={!dataReady || saving}
                onChange={(e) =>
                  setSeo((prev) => ({
                    ...prev,
                    seoDescription: e.target.value,
                  }))
                }
                placeholder="Test garantili, merkezi tedarikli oto beyin platformu..."
                className={`${inputClass} resize-y`}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="seoKeywords"
                className="text-sm font-semibold text-navy-900"
              >
                Anahtar Kelimeler
              </label>
              <input
                id="seoKeywords"
                type="text"
                maxLength={250}
                value={seo.seoKeywords}
                disabled={!dataReady || saving}
                onChange={(e) =>
                  setSeo((prev) => ({ ...prev, seoKeywords: e.target.value }))
                }
                placeholder="oto beyin, ecu, tcu, abs, bcm, airbag"
                className={inputClass}
              />
              <p className="text-xs text-slate-500">
                Virgülle ayırın. En fazla 250 karakter.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="space-y-1.5">
                <label
                  htmlFor="gaMeasurementId"
                  className="text-sm font-semibold text-navy-900"
                >
                  GA4 Measurement ID
                </label>
                <input
                  id="gaMeasurementId"
                  type="text"
                  value={seo.gaMeasurementId}
                  disabled={!dataReady || saving}
                  onChange={(e) =>
                    setSeo((prev) => ({
                      ...prev,
                      gaMeasurementId: e.target.value,
                    }))
                  }
                  placeholder="G-XXXXXXXXXX"
                  className={`${inputClass} font-mono`}
                />
                <p className="text-xs text-slate-500">
                  Boş bırakılırsa izleme kodu eklenmez.
                </p>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="searchConsoleVerification"
                  className="text-sm font-semibold text-navy-900"
                >
                  Search Console Doğrulama Kodu
                </label>
                <input
                  id="searchConsoleVerification"
                  type="text"
                  maxLength={200}
                  value={seo.searchConsoleVerification}
                  disabled={!dataReady || saving}
                  onChange={(e) =>
                    setSeo((prev) => ({
                      ...prev,
                      searchConsoleVerification: e.target.value,
                    }))
                  }
                  placeholder="google-site-verification içerik değeri"
                  className={inputClass}
                />
                <p className="text-xs text-slate-500">
                  Google Search Console HTML etiketi içeriği.
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4 bg-slate-50/60">
            {loading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                Ayarlar yükleniyor...
              </span>
            )}
            <button
              type="submit"
              disabled={saving || !dataReady}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {saving ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>
        </form>

        <aside className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70">
            <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
              <ListChecks className="w-5 h-5 text-orange-500" />
              Kontrol Listesi
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Yayına almadan önce SEO çıktılarını doğrulayın.
            </p>
          </div>

          <div className="p-6 space-y-4">
            <a
              href="/sitemap.xml"
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:border-orange-300 hover:bg-orange-50/40 transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]"
            >
              <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center shrink-0">
                <Globe2 className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                  sitemap.xml
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </span>
                <span className="block text-xs text-slate-600 mt-0.5">
                  Tüm ürün ve sayfa adresleri
                </span>
              </span>
            </a>

            <a
              href="/robots.txt"
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:border-orange-300 hover:bg-orange-50/40 transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]"
            >
              <span className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                  robots.txt
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </span>
                <span className="block text-xs text-slate-600 mt-0.5">
                  Arama motoru tarama kuralları
                </span>
              </span>
            </a>

            <a
              href="https://search.google.com/search-console"
              target="_blank"
              rel="noreferrer"
              className="flex items-start gap-3 rounded-xl border border-slate-200 px-4 py-3 hover:border-orange-300 hover:bg-orange-50/40 transition-[background-color,border-color,transform] duration-150 active:scale-[0.97]"
            >
              <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Search className="w-4 h-4" />
              </span>
              <span className="min-w-0">
                <span className="flex items-center gap-1.5 text-sm font-semibold text-navy-900">
                  Search Console
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </span>
                <span className="block text-xs text-slate-600 mt-0.5">
                  Dizinleme ve doğrulama durumu
                </span>
              </span>
            </a>

            <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 px-4 py-3.5">
              <p className="flex items-start gap-2 text-xs font-medium text-emerald-800 leading-relaxed">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                Meta etiketleri site başlığına uygulanır. Kaydedilen başlık,
                açıklama ve anahtar kelimeler tüm sayfaların varsayılan SEO
                değerlerini günceller.
              </p>
            </div>
          </div>
        </aside>
      </div>

      <section className="space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-500" />
              Ziyaretçi İlgi Analizi
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Sayfa görüntüleme, ürün etkileşimi, trafik kaynakları ve talep
              hunisi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5">
              {([7, 30] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setInsightDays(value)}
                  className={`px-3 py-1.5 rounded-[10px] text-xs font-bold tabular-nums cursor-pointer ${
                    insightDays === value
                      ? "bg-navy-950 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {value} gün
                </button>
              ))}
            </div>
            <Link
              href="/admin/analytics/isi-haritasi"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-sm font-bold text-white shadow-xs active:scale-[0.97]"
            >
              <Flame className="w-4 h-4" />
              Isı Haritası
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>

        {insightsError ? (
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-6">
            <p className="flex items-start gap-2 text-sm font-medium text-rose-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              {insightsError}
            </p>
            <button
              type="button"
              onClick={() => void loadInsights()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-300 bg-white text-sm font-bold text-rose-700 hover:bg-rose-100 active:scale-[0.97] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Tekrar dene
            </button>
          </div>
        ) : insightsLoading || !insights ? (
          <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-12 text-sm text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
            Ziyaretçi verileri yükleniyor...
          </div>
        ) : !hasAnalytics ? (
          <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center">
            <Eye className="w-8 h-8 mx-auto text-slate-300" />
            <p className="mt-3 text-sm font-semibold text-navy-900">
              Son {insightDays} günde henüz ziyaretçi verisi yok.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Olaylar toplanmaya başladığında bu bölüm otomatik olarak dolacak.
            </p>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
              {INSIGHT_CARDS.map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.key}
                    className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${card.iconClass}`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="text-xs font-semibold text-slate-600 leading-tight">
                        {card.label}
                      </span>
                    </div>
                    <p
                      className={`mt-3 text-2xl font-extrabold tabular-nums ${card.valueClass}`}
                    >
                      {formatNumber(insights.totals[card.key])}
                    </p>
                  </div>
                );
              })}
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
              <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                  <h3 className="text-sm font-bold text-navy-900">
                    Günlük Etkileşim
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-navy-900" />
                      Görüntüleme
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-orange-500" />
                      Ürün İnceleme
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="w-2.5 h-2.5 rounded-sm bg-emerald-500" />
                      Talep
                    </span>
                  </div>
                </div>
                <div className="p-5">
                  <div className="overflow-x-auto">
                    <div className="flex h-44 min-w-[520px] items-end gap-1">
                      {insights.daily.map((day, index) => {
                        const showLabel =
                          insights.daily.length <= 14 ||
                          index % 5 === 0 ||
                          index === insights.daily.length - 1;
                        const barHeight = (value: number) =>
                          value > 0
                            ? `${Math.max((value / dailyMax) * 100, 3)}%`
                            : "2px";
                        return (
                          <div
                            key={day.date}
                            className="flex h-full flex-1 flex-col items-center justify-end gap-1.5"
                          >
                            <div className="flex h-36 w-full items-end justify-center gap-[2px]">
                              <span
                                className="w-1/3 max-w-[4px] rounded-t-sm bg-navy-900"
                                style={{ height: barHeight(day.pageViews) }}
                                title={`${day.date}: ${formatNumber(day.pageViews)} görüntüleme`}
                              />
                              <span
                                className="w-1/3 max-w-[4px] rounded-t-sm bg-orange-500"
                                style={{ height: barHeight(day.productClicks) }}
                                title={`${day.date}: ${formatNumber(day.productClicks)} ürün inceleme`}
                              />
                              <span
                                className="w-1/3 max-w-[4px] rounded-t-sm bg-emerald-500"
                                style={{ height: barHeight(day.inquiries) }}
                                title={`${day.date}: ${formatNumber(day.inquiries)} talep`}
                              />
                            </div>
                            <span className="h-4 text-[10px] leading-4 text-slate-400 tabular-nums whitespace-nowrap">
                              {showLabel ? day.date.slice(5) : ""}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
                <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
                  <h3 className="text-sm font-bold text-navy-900">
                    Dönüşüm Hunisi
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-600">
                    İlk adıma göre dönüşüm oranları.
                  </p>
                </div>
                <div className="p-5 space-y-4">
                  {insights.funnel.map((step) => {
                    const base = insights.funnel[0]?.count ?? 0;
                    const pct = base > 0 ? (step.count / base) * 100 : 0;
                    return (
                      <div key={step.step}>
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="font-medium text-slate-700">
                            {step.step}
                          </span>
                          <span className="shrink-0 text-xs font-bold text-navy-900 tabular-nums">
                            {formatNumber(step.count)} · {formatPercent(pct)}
                          </span>
                        </div>
                        <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-navy-900 to-orange-500"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
              <RankTable
                title="En Çok Görüntülenen Sayfalar"
                itemLabel="Sayfa"
                emptyText={`Son ${insightDays} günde sayfa görüntülemesi yok.`}
                rows={insights.topPages.map((row) => ({
                  label: row.path,
                  value: row.views,
                }))}
              />
              <RankTable
                title="En Çok İncelenen Ürünler"
                itemLabel="Ürün"
                emptyText={`Son ${insightDays} günde ürün incelemesi yok.`}
                rows={insights.topProducts.map((row) => ({
                  label: row.label,
                  value: row.clicks,
                }))}
              />
              <RankTable
                title="Trafik Kaynakları"
                itemLabel="Kaynak"
                emptyText="Trafik kaynağı verisi yok."
                rows={insights.referrers.map((row) => ({
                  label: row.host,
                  value: row.views,
                }))}
              />
              <RankTable
                title="Cihazlar"
                itemLabel="Cihaz"
                emptyText="Cihaz verisi yok."
                rows={insights.devices.map((row) => ({
                  label: row.device,
                  value: row.views,
                }))}
              />
            </div>
          </>
        )}
      </section>

      <section className="space-y-5">
        <div>
          <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
            <PlugZap className="w-5 h-5 text-orange-500" />
            Araç Entegrasyonları
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Microsoft Clarity, PageSpeed ve SerpAPI bağlantı bilgileri.
          </p>
        </div>

        <form
          onSubmit={handleToolsSave}
          className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden"
        >
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-6 py-5">
            <div>
              <h3 className="text-sm font-bold text-navy-900">
                Entegrasyon Ayarları
              </h3>
              <p className="mt-0.5 text-xs text-slate-600">
                Anahtarlar yalnızca yönetici tarafında saklanır.
              </p>
            </div>
            {toolsLoading && (
              <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
                Yükleniyor...
              </span>
            )}
          </div>

          {toolsFeedback && (
            <div
              role="status"
              className={`flex items-start gap-2.5 border-b px-6 py-3 text-sm font-medium ${
                toolsFeedback.type === "success"
                  ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                  : "border-rose-200 bg-rose-50 text-rose-800"
              }`}
            >
              {toolsFeedback.type === "success" ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{toolsFeedback.text}</span>
            </div>
          )}

          <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="clarityProjectId"
                className="text-sm font-semibold text-navy-900"
              >
                Microsoft Clarity Project ID
              </label>
              <input
                id="clarityProjectId"
                type="text"
                maxLength={200}
                value={tools?.clarityProjectId ?? ""}
                disabled={toolsDisabled}
                onChange={(e) =>
                  setTools((prev) =>
                    prev ? { ...prev, clarityProjectId: e.target.value } : prev
                  )
                }
                placeholder="ör. abcd1234ef"
                className={`${inputClass} font-mono`}
              />
              {tools?.clarityProjectId.trim() ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Clarity betiği siteye eklenecek
                </p>
              ) : (
                <p className="text-xs text-slate-500">
                  Boş bırakılırsa Clarity etkinleştirilmez.
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="pagespeedApiKey"
                className="text-sm font-semibold text-navy-900 inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4 text-slate-400" />
                PageSpeed API Anahtarı
              </label>
              <input
                id="pagespeedApiKey"
                type="password"
                autoComplete="new-password"
                maxLength={200}
                value={tools?.pagespeedApiKey ?? ""}
                disabled={toolsDisabled}
                onChange={(e) =>
                  setTools((prev) =>
                    prev ? { ...prev, pagespeedApiKey: e.target.value } : prev
                  )
                }
                placeholder="Google PageSpeed Insights anahtarı"
                className={`${inputClass} font-mono`}
              />
              <p className="text-xs text-slate-500">
                Hız ölçümleri için kullanılacak API anahtarı.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="serpApiKey"
                className="text-sm font-semibold text-navy-900 inline-flex items-center gap-1.5"
              >
                <KeyRound className="w-4 h-4 text-slate-400" />
                SerpAPI Anahtarı
              </label>
              <input
                id="serpApiKey"
                type="password"
                autoComplete="new-password"
                maxLength={200}
                value={tools?.serpApiKey ?? ""}
                disabled={toolsDisabled}
                onChange={(e) =>
                  setTools((prev) =>
                    prev ? { ...prev, serpApiKey: e.target.value } : prev
                  )
                }
                placeholder="SerpAPI anahtarı"
                className={`${inputClass} font-mono`}
              />
              <p className="text-xs text-slate-500">
                Sıralama takibi ve rakip analizi için kullanılır.
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="analyticsRetentionDays"
                className="text-sm font-semibold text-navy-900"
              >
                Veri Saklama Süresi (gün)
              </label>
              <input
                id="analyticsRetentionDays"
                type="number"
                min={7}
                max={365}
                value={tools?.analyticsRetentionDays ?? 90}
                disabled={toolsDisabled}
                onChange={(e) =>
                  setTools((prev) =>
                    prev
                      ? {
                          ...prev,
                          analyticsRetentionDays: Number(e.target.value),
                        }
                      : prev
                  )
                }
                className={`${inputClass} tabular-nums`}
              />
              <p className="text-xs text-slate-500">
                7-365 gün arasında. Bu süreden eski analitik olayları otomatik
                temizlenir.
              </p>
            </div>
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-slate-200 bg-slate-50/60 px-6 py-4">
            <button
              type="submit"
              disabled={toolsDisabled}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
            >
              {toolsSaving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              {toolsSaving ? "Kaydediliyor..." : "Kaydet"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
