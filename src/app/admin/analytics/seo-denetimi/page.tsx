"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  Gauge,
  Info,
  LayoutList,
  Loader2,
  Search,
  Smartphone,
  XCircle,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface SeoCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface PageAudit {
  url: string;
  status: number;
  checks: SeoCheck[];
}

interface SeoIssue {
  url: string;
  id: string;
  label: string;
  detail: string;
}

interface PageSpeed {
  performanceScore: number | null;
  lcp: string | null;
  cls: string | null;
  tbt: string | null;
}

interface AuditResult {
  auditedAt: string;
  baseUrl: string;
  score: number;
  totalChecks: number;
  passedChecks: number;
  pages: PageAudit[];
  issues: SeoIssue[];
  pagespeed: PageSpeed | null;
  pagespeedError: string | null;
  pagespeedConfigured: boolean;
  pagespeedTarget: string;
}

const RING_RADIUS = 46;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function scoreTone(score: number) {
  if (score >= 90) {
    return {
      stroke: "stroke-emerald-500",
      text: "text-emerald-600",
      bg: "bg-emerald-50",
      border: "border-emerald-200",
      label: "Mükemmel",
    };
  }
  if (score >= 70) {
    return {
      stroke: "stroke-amber-500",
      text: "text-amber-600",
      bg: "bg-amber-50",
      border: "border-amber-200",
      label: "Geliştirilebilir",
    };
  }
  return {
    stroke: "stroke-rose-500",
    text: "text-rose-600",
    bg: "bg-rose-50",
    border: "border-rose-200",
    label: "Zayıf",
  };
}

function statusBadgeClass(status: number) {
  return status === 200
    ? "bg-emerald-50 border-emerald-200 text-emerald-700"
    : "bg-rose-50 border-rose-200 text-rose-700";
}

function formatAuditTime(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-slate-200/70 ${className}`} />;
}

export default function SeoAuditPage() {
  const [result, setResult] = useState<AuditResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleAudit() {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/seo/audit", {
        method: "POST",
        cache: "no-store",
      });
      const data = await res.json().catch(() => null);
      if (!res.ok) {
        setError(data?.error || "SEO denetimi başlatılamadı.");
        return;
      }
      setResult(data as AuditResult);
    } catch {
      setError("SEO denetimi sırasında bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }

  const tone = scoreTone(result?.score ?? 0);

  const issuesByUrl = useMemo(() => {
    const grouped = new Map<string, SeoIssue[]>();
    for (const issue of result?.issues ?? []) {
      const list = grouped.get(issue.url) ?? [];
      list.push(issue);
      grouped.set(issue.url, list);
    }
    return Array.from(grouped.entries());
  }, [result]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/analytics" label="Analytics & SEO" />
        <AdminBreadcrumb
          items={[
            { label: "Analytics & SEO", href: "/admin/analytics" },
            { label: "SEO Denetimi" },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Gauge className="w-6 h-6 text-orange-500" />
            <span>SEO Denetimi</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Site içi sayfaları başlık, meta açıklama, canonical ve yapısal veri
            açısından tarar; mobil PageSpeed metriklerini gösterir.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void handleAudit()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-navy-950 text-white text-sm font-bold hover:bg-navy-900 transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shrink-0"
        >
          {loading ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Search className="w-4 h-4 text-orange-400" />
          )}
          {loading ? "Denetleniyor..." : "Denetimi Başlat"}
        </button>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label="Denetim çalışıyor">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="rounded-2xl border border-slate-200 bg-white p-6 flex items-center gap-6">
              <Skeleton className="w-32 h-32 rounded-full shrink-0" />
              <div className="flex-1 space-y-3">
                <Skeleton className="h-4 w-2/3" />
                <Skeleton className="h-4 w-1/2" />
                <Skeleton className="h-4 w-3/4" />
              </div>
            </div>
            <div className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 space-y-4">
              <Skeleton className="h-5 w-40" />
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[0, 1, 2, 3].map((item) => (
                  <Skeleton key={item} className="h-16" />
                ))}
              </div>
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-6 space-y-3">
            {[0, 1, 2, 3, 4].map((item) => (
              <Skeleton key={item} className="h-10" />
            ))}
          </div>
        </div>
      )}

      {!loading && !result && !error && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center">
          <Gauge className="w-10 h-10 text-slate-300 mx-auto" />
          <h2 className="mt-4 text-lg font-bold text-navy-900">
            Henüz denetim yapılmadı
          </h2>
          <p className="mt-1 text-sm text-slate-600 max-w-md mx-auto">
            Ana sayfa, takip, tedarikçi başvuru, B2B bayilik ve giriş sayfaları
            taranarak teknik SEO kontrolleri puanlanır.
          </p>
        </div>
      )}

      {!loading && result && (
        <>
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-stretch">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs flex flex-col">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-navy-900">SEO Skoru</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {result.passedChecks}/{result.totalChecks} kontrol geçti
                  </p>
                </div>
                <span
                  className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-bold ${tone.bg} ${tone.border} ${tone.text}`}
                >
                  {tone.label}
                </span>
              </div>
              <div className="mt-5 flex-1 flex items-center justify-center">
                <div className="relative w-36 h-36">
                  <svg
                    viewBox="0 0 120 120"
                    className="w-full h-full -rotate-90"
                    aria-hidden="true"
                  >
                    <circle
                      cx="60"
                      cy="60"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="10"
                      className="stroke-slate-200"
                    />
                    <circle
                      cx="60"
                      cy="60"
                      r={RING_RADIUS}
                      fill="none"
                      strokeWidth="10"
                      strokeLinecap="round"
                      strokeDasharray={RING_CIRCUMFERENCE}
                      strokeDashoffset={
                        RING_CIRCUMFERENCE -
                        (Math.min(100, Math.max(0, result.score)) / 100) *
                          RING_CIRCUMFERENCE
                      }
                      className={`${tone.stroke} transition-[stroke-dashoffset] duration-700`}
                    />
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center">
                    <span className={`text-3xl font-extrabold tabular-nums ${tone.text}`}>
                      {result.score}
                    </span>
                    <span className="text-[10px] font-semibold tracking-wide text-slate-500">
                      / 100
                    </span>
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500 text-center">
                Son denetim: {formatAuditTime(result.auditedAt)}
              </p>
            </section>

            <section className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
              <div className="flex items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
                  <Smartphone className="w-5 h-5 text-orange-500" />
                  PageSpeed (Mobil)
                </h2>
                {result.pagespeedConfigured && result.pagespeed && (
                  <span className="text-xs text-slate-500 break-all">
                    {result.pagespeedTarget}
                  </span>
                )}
              </div>

              {!result.pagespeedConfigured ? (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3.5 text-sm text-amber-900">
                  <Info className="w-4 h-4 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <p className="font-semibold">PageSpeed API anahtarı gerekli</p>
                    <p className="text-amber-800">
                      Mobil performans ölçümü için Google PageSpeed Insights
                      anahtarı tanımlanmalı.{" "}
                      <Link
                        href="/admin/analytics"
                        className="font-bold underline underline-offset-2 hover:text-amber-950"
                      >
                        Genel Bakış sayfasına git
                      </Link>
                    </p>
                  </div>
                </div>
              ) : result.pagespeed ? (
                <div className="mt-5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
                      <p className="text-xs font-semibold text-slate-500">
                        Performans
                      </p>
                      <p
                        className={`mt-1 text-2xl font-extrabold tabular-nums ${
                          scoreTone(result.pagespeed.performanceScore ?? 0).text
                        }`}
                      >
                        {result.pagespeed.performanceScore ?? "—"}
                      </p>
                    </div>
                    {[
                      { label: "LCP", value: result.pagespeed.lcp },
                      { label: "CLS", value: result.pagespeed.cls },
                      { label: "TBT", value: result.pagespeed.tbt },
                    ].map((metric) => (
                      <div
                        key={metric.label}
                        className="rounded-xl border border-slate-200 px-4 py-3"
                      >
                        <p className="text-xs font-semibold text-slate-500">
                          {metric.label}
                        </p>
                        <p className="mt-1 text-lg font-bold text-navy-950 tabular-nums break-all">
                          {metric.value ?? "—"}
                        </p>
                      </div>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-slate-500">
                    Lighthouse mobil stratejisi ile ölçülür; LCP ve TBT süre,
                    CLS birimsiz skordur.
                  </p>
                </div>
              ) : (
                <div className="mt-5 flex items-start gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3.5 text-sm text-rose-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">PageSpeed analizi alınamadı</p>
                    <p className="mt-0.5">{result.pagespeedError}</p>
                  </div>
                </div>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-navy-900">
                  Sayfa Bazlı Kontroller
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Rozetlerin üzerine gelerek kontrol detayını görüntüleyin.
                </p>
              </div>
              <span className="text-xs font-semibold text-slate-500">
                {result.pages.length} sayfa tarandı
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] text-sm">
                <thead className="bg-white text-left text-xs uppercase tracking-wide text-slate-500">
                  <tr className="border-b border-slate-200">
                    <th className="px-6 py-3 font-bold">Sayfa</th>
                    <th className="px-4 py-3 font-bold">Durum</th>
                    <th className="px-4 py-3 font-bold">Geçen</th>
                    <th className="px-4 py-3 font-bold">Başarısız</th>
                    <th className="px-6 py-3 font-bold">Kontroller</th>
                  </tr>
                </thead>
                <tbody>
                  {result.pages.map((page) => {
                    const passed = page.checks.filter((check) => check.ok).length;
                    const failed = page.checks.length - passed;
                    return (
                      <tr
                        key={page.url}
                        className="border-b border-slate-100 last:border-0 align-top"
                      >
                        <td className="px-6 py-4">
                          <a
                            href={page.url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 font-semibold text-navy-900 hover:text-orange-600 break-all"
                          >
                            {page.url.replace(result.baseUrl, "") || "/"}
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums ${statusBadgeClass(
                              page.status
                            )}`}
                          >
                            {page.status === 0 ? "Erişilemedi" : `HTTP ${page.status}`}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-emerald-200 bg-emerald-50 text-xs font-bold text-emerald-700 tabular-nums">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            {passed}
                          </span>
                        </td>
                        <td className="px-4 py-4">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border text-xs font-bold tabular-nums ${
                              failed > 0
                                ? "border-rose-200 bg-rose-50 text-rose-700"
                                : "border-slate-200 bg-slate-50 text-slate-500"
                            }`}
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            {failed}
                          </span>
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex flex-wrap gap-1.5">
                            {page.checks.map((check) => (
                              <span
                                key={check.id}
                                title={check.detail}
                                className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] font-semibold cursor-help ${
                                  check.ok
                                    ? "border-emerald-200 bg-emerald-50/70 text-emerald-700"
                                    : "border-rose-200 bg-rose-50 text-rose-700"
                                }`}
                              >
                                {check.ok ? (
                                  <CheckCircle2 className="w-3 h-3" />
                                ) : (
                                  <XCircle className="w-3 h-3" />
                                )}
                                {check.label}
                              </span>
                            ))}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
                <LayoutList className="w-5 h-5 text-orange-500" />
                Başarısız Maddeler
              </h2>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {result.issues.length} sorun
              </span>
            </div>
            {result.issues.length === 0 ? (
              <div className="px-6 py-8 flex items-center gap-3 text-sm font-semibold text-emerald-700">
                <CheckCircle2 className="w-5 h-5" />
                Tüm kontroller geçti. Harika iş!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {issuesByUrl.map(([url, issues]) => (
                  <div key={url} className="px-6 py-4">
                    <p className="text-xs font-bold uppercase tracking-wide text-slate-500 break-all">
                      {url.replace(result.baseUrl, "") || "/"}
                    </p>
                    <ul className="mt-2 space-y-1.5">
                      {issues.map((issue) => (
                        <li
                          key={`${url}-${issue.id}`}
                          className="flex items-start gap-2 text-sm"
                        >
                          <XCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-500" />
                          <span className="text-navy-900">
                            <span className="font-semibold">{issue.label}:</span>{" "}
                            <span className="text-slate-600">{issue.detail}</span>
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
