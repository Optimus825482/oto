"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Flame,
  Loader2,
  MousePointerClick,
  RefreshCw,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface HeatmapCell {
  x: number;
  y: number;
  count: number;
}

interface HeatmapData {
  heatmap: HeatmapCell[];
  topElements: { label: string; count: number }[];
  paths: string[];
}

const GRID_COLS = 24;
const GRID_ROWS = 14;

const selectClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-950 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 disabled:bg-slate-50 disabled:text-slate-500";

function formatNumber(value: number) {
  return new Intl.NumberFormat("tr-TR").format(value);
}

/** Kırmızı-turuncu yoğunluk tonu. */
function heatColor(count: number, max: number): string {
  if (count <= 0) return "#f1f5f9";
  const ratio = Math.min(count / Math.max(max, 1), 1);
  const from = [251, 191, 36];
  const to = [190, 18, 60];
  const rgb = from.map((channel, index) =>
    Math.round(channel + (to[index] - channel) * ratio)
  );
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${0.55 + ratio * 0.45})`;
}

export default function AdminAnalyticsHeatmapPage() {
  const [path, setPath] = useState("/");
  const [days, setDays] = useState<7 | 30>(7);
  const [data, setData] = useState<HeatmapData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const res = await fetch(
        `/api/admin/analytics/insights?days=${days}&path=${encodeURIComponent(path)}`,
        { cache: "no-store" }
      );
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Isı haritası verileri yüklenemedi.");
        return;
      }
      setData({
        heatmap: json.heatmap ?? [],
        topElements: json.topElements ?? [],
        paths: json.paths ?? [],
      });
    } catch {
      setError("Isı haritası verileri yüklenirken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [days, path]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const bins = new Map<string, number>();
  for (const cell of data?.heatmap ?? []) {
    bins.set(`${cell.x}:${cell.y}`, cell.count);
  }

  const max = (data?.heatmap ?? []).reduce(
    (acc, cell) => Math.max(acc, cell.count),
    0
  );
  const totalClicks = (data?.heatmap ?? []).reduce(
    (acc, cell) => acc + cell.count,
    0
  );
  const topMax = (data?.topElements ?? []).reduce(
    (acc, row) => Math.max(acc, row.count),
    0
  );
  const pathOptions =
    data && data.paths.includes(path) ? data.paths : [path, ...(data?.paths ?? [])];
  const empty = !loading && !error && totalClicks === 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/analytics" label="Analytics & SEO" />
        <AdminBreadcrumb
          items={[
            { label: "Analytics & SEO", href: "/admin/analytics" },
            { label: "Tıklama Isı Haritası" },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Flame className="w-6 h-6 text-orange-500" />
            <span>Tıklama Isı Haritası</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ziyaretçilerin sayfada en çok tıkladığı bölgeleri gösterir.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-navy-900 hover:bg-slate-50 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Yenile
        </button>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-end gap-4">
          <div className="flex-1 min-w-0 space-y-1.5">
            <label
              htmlFor="heatmapPath"
              className="text-sm font-semibold text-navy-900"
            >
              Sayfa
            </label>
            <select
              id="heatmapPath"
              value={path}
              onChange={(e) => setPath(e.target.value)}
              disabled={loading && !data}
              className={`${selectClass} font-mono`}
            >
              {pathOptions.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <span className="text-sm font-semibold text-navy-900 inline-block">
              Dönem
            </span>
            <div className="inline-flex rounded-xl border border-slate-300 bg-white p-0.5">
              {([7, 30] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDays(value)}
                  className={`px-3.5 py-2 rounded-[10px] text-xs font-bold tabular-nums cursor-pointer ${
                    days === value
                      ? "bg-navy-950 text-white"
                      : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {value} gün
                </button>
              ))}
            </div>
          </div>
          <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5">
            <MousePointerClick className="w-4 h-4 text-orange-500" />
            <span className="text-sm font-bold text-navy-900 tabular-nums">
              {loading ? "—" : formatNumber(totalClicks)}
            </span>
            <span className="text-xs font-medium text-slate-600">tıklama</span>
          </div>
        </div>
      </div>

      {error ? (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-5 py-6">
          <p className="flex items-start gap-2 text-sm font-medium text-rose-800">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            {error}
          </p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-rose-300 bg-white text-sm font-bold text-rose-700 hover:bg-rose-100 active:scale-[0.97] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Tekrar dene
          </button>
        </div>
      ) : loading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-16 text-sm text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
          Isı haritası yükleniyor...
        </div>
      ) : empty ? (
        <div className="rounded-2xl border border-slate-200 bg-white px-5 py-16 text-center">
          <Flame className="w-9 h-9 mx-auto text-slate-300" />
          <p className="mt-3 text-sm font-semibold text-navy-900">
            Bu sayfa için henüz tıklama verisi yok
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Son {days} günde <span className="font-mono">{path}</span>{" "}
            sayfasında koordinatlı tıklama kaydı bulunmuyor.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6 items-start">
          <div className="xl:col-span-2 rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-4">
              <div>
                <h2 className="text-sm font-bold text-navy-900">
                  Tıklama Yoğunluğu
                </h2>
                <p className="mt-0.5 text-xs text-slate-600">
                  24 x 14 ızgara · yatay sol-sağ, dikey yukarı-aşağı konum.
                </p>
              </div>
              <div className="flex items-center gap-2 text-[11px] font-medium text-slate-600">
                <span>Az</span>
                <span className="h-2.5 w-24 rounded-full bg-gradient-to-r from-amber-200 via-orange-500 to-rose-700" />
                <span>Çok</span>
              </div>
            </div>
            <div className="p-5">
              <div className="overflow-x-auto">
                <div className="min-w-[560px]">
                  <div
                    className="grid gap-1"
                    style={{
                      gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
                    }}
                  >
                    {Array.from({ length: GRID_ROWS }).flatMap((_, y) =>
                      Array.from({ length: GRID_COLS }).map((__, x) => {
                        const count = bins.get(`${x}:${y}`) ?? 0;
                        return (
                          <div
                            key={`${x}:${y}`}
                            className="aspect-square rounded-[3px]"
                            style={{ backgroundColor: heatColor(count, max) }}
                            title={`X: ${x}, Y: ${y} · ${formatNumber(count)} tıklama`}
                            aria-label={`${x}. sütun, ${y}. satır: ${formatNumber(count)} tıklama`}
                          />
                        );
                      })
                    )}
                  </div>
                </div>
              </div>
              <p className="mt-4 text-xs text-slate-500">
                Izgara, sayfa görünümünün yüzde olarak bölünmüş halidir. Renk
                koyulaştıkça aynı bölgedeki tıklama sayısı artar.
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
            <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-4">
              <h2 className="text-sm font-bold text-navy-900">
                En Çok Tıklanan Öğeler
              </h2>
              <p className="mt-0.5 text-xs text-slate-600">
                <span className="font-mono">{path}</span> sayfası
              </p>
            </div>
            <div className="p-5">
              {data?.topElements.length === 0 ? (
                <p className="text-xs text-slate-500">
                  Etiketli tıklama kaydı bulunmuyor.
                </p>
              ) : (
                <ul className="space-y-3">
                  {(data?.topElements ?? []).map((row, index) => (
                    <li key={`${row.label}-${index}`}>
                      <div className="flex items-center justify-between gap-3 text-sm">
                        <span
                          className="truncate font-medium text-slate-700"
                          title={row.label}
                        >
                          {row.label}
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-navy-900">
                          {formatNumber(row.count)}
                        </span>
                      </div>
                      <div className="mt-1 h-1 overflow-hidden rounded-full bg-slate-100">
                        <div
                          className="h-full rounded-full bg-orange-400"
                          style={{
                            width: `${topMax > 0 ? (row.count / topMax) * 100 : 0}%`,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
