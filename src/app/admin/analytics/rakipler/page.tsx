"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Globe2,
  Loader2,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface SnapshotChange {
  field: "title" | "description";
  from: string | null;
  to: string | null;
}

interface RankResult {
  keyword: string;
  position: number | null;
}

interface CompetitorSnapshot {
  title: string | null;
  description: string | null;
  h1Count: number;
  canonical: string | null;
  ogTitle: string | null;
  ogImage: string | null;
  hasJsonLd: boolean;
  htmlBytes: number;
  wordCount: number;
  status: number;
  checkedAt: string;
  changes: SnapshotChange[];
  pagespeed: {
    performanceScore: number | null;
    lcp: number | null;
    cls: number | null;
  } | null;
  ranks: RankResult[] | null;
}

interface Competitor {
  id: string;
  name: string;
  domain: string;
  keywords: string[];
  notes: string | null;
  lastCheckedAt: string | null;
  lastSnapshot: CompetitorSnapshot | null;
}

interface Feedback {
  type: "success" | "error";
  text: string;
}

const EMPTY_FORM = { name: "", domain: "", keywords: "", notes: "" };

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-950 placeholder:text-slate-400 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20 disabled:bg-slate-50 disabled:text-slate-500";

function formatDate(value: string | null) {
  if (!value) return "Kontrol edilmedi";
  return new Intl.DateTimeFormat("tr-TR", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}

function formatBytes(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function scoreClass(score: number) {
  if (score >= 90) return "border-emerald-200 bg-emerald-50 text-emerald-700";
  if (score >= 50) return "border-orange-200 bg-orange-50 text-orange-700";
  return "border-rose-200 bg-rose-50 text-rose-700";
}

function SeoBadge({ ok, label }: { ok: boolean; label: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-semibold ${
        ok
          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
          : "border-slate-200 bg-slate-50 text-slate-500"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-emerald-500" : "bg-slate-400"
        }`}
      />
      {label}
    </span>
  );
}

export default function AdminCompetitorsPage() {
  const [competitors, setCompetitors] = useState<Competitor[]>([]);
  const [serpConfigured, setSerpConfigured] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [checkingId, setCheckingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);

  const loadData = useCallback(
    async (isManualRefresh = false, clearFeedback = true) => {
      if (isManualRefresh) setRefreshing(true);
      else setLoading(true);
      if (clearFeedback) setFeedback(null);

      try {
        const res = await fetch("/api/admin/seo/competitors", {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          setFeedback({
            type: "error",
            text: data.error || "Rakip listesi yüklenemedi.",
          });
          return;
        }
        setCompetitors(data.competitors ?? []);
        setSerpConfigured(Boolean(data.serpConfigured));
      } catch {
        setFeedback({
          type: "error",
          text: "Rakip listesi yüklenirken bağlantı hatası oluştu.",
        });
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    []
  );

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    const keywords = form.keywords
      .split(",")
      .map((keyword) => keyword.trim())
      .filter((keyword) => keyword.length > 0)
      .slice(0, 10);

    try {
      const res = await fetch("/api/admin/seo/competitors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: form.name,
          domain: form.domain,
          keywords,
          notes: form.notes.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Rakip eklenemedi.",
        });
        return;
      }
      setForm(EMPTY_FORM);
      await loadData(false, false);
      setFeedback({
        type: "success",
        text: "Rakip eklendi. İlk kontrolü başlatabilirsiniz.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Rakip eklenirken bağlantı hatası oluştu.",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleCheck(competitor: Competitor) {
    setCheckingId(competitor.id);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/admin/seo/competitors/${competitor.id}/check`,
        { method: "POST" }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Rakip kontrol edilemedi.",
        });
        return;
      }
      const updated = data.competitor as Competitor;
      setCompetitors((prev) =>
        prev.map((item) => (item.id === updated.id ? updated : item))
      );
      if (typeof data.serpConfigured === "boolean") {
        setSerpConfigured(data.serpConfigured);
      }
      setExpandedId(updated.id);
      const changeCount = updated.lastSnapshot?.changes.length ?? 0;
      setFeedback({
        type: "success",
        text:
          changeCount > 0
            ? `${competitor.name} kontrol edildi. ${changeCount} içerik değişikliği bulundu.`
            : `${competitor.name} kontrol edildi. Title ve description değişmedi.`,
      });
    } catch {
      setFeedback({
        type: "error",
        text: "Rakip kontrol edilirken bağlantı hatası oluştu.",
      });
    } finally {
      setCheckingId(null);
    }
  }

  async function handleDelete(competitor: Competitor) {
    if (!window.confirm(`"${competitor.name}" takipten silinsin mi?`)) return;

    setDeletingId(competitor.id);
    setFeedback(null);

    try {
      const res = await fetch(
        `/api/admin/seo/competitors/${competitor.id}`,
        { method: "DELETE" }
      );
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.error || "Rakip silinemedi.",
        });
        return;
      }
      setCompetitors((prev) =>
        prev.filter((item) => item.id !== competitor.id)
      );
      if (expandedId === competitor.id) setExpandedId(null);
      setFeedback({ type: "success", text: "Rakip takipten çıkarıldı." });
    } catch {
      setFeedback({
        type: "error",
        text: "Rakip silinirken bağlantı hatası oluştu.",
      });
    } finally {
      setDeletingId(null);
    }
  }

  function renderRanks(competitor: Competitor) {
    const snapshot = competitor.lastSnapshot;
    if (competitor.keywords.length === 0) {
      return (
        <p className="text-xs text-slate-500">
          Sıralama takibi için anahtar kelime eklenmedi.
        </p>
      );
    }
    if (!serpConfigured) {
      return (
        <p className="text-xs text-slate-600">
          Sıralama verisi için{" "}
          <a
            href="https://serpapi.com/manage-api-key"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-orange-600 hover:text-orange-700"
          >
            SerpAPI anahtarı gerekli
            <ExternalLink className="h-3 w-3" />
          </a>
        </p>
      );
    }
    if (!snapshot?.ranks || snapshot.ranks.length === 0) {
      return (
        <p className="text-xs text-slate-500">
          Henüz sıralama verisi yok. Kontrol Et ile alınır.
        </p>
      );
    }
    return (
      <ul className="space-y-1.5">
        {snapshot.ranks.map((rank) => (
          <li
            key={rank.keyword}
            className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5"
          >
            <span className="min-w-0 truncate text-xs text-slate-700">
              {rank.keyword}
            </span>
            {rank.position === null ? (
              <span className="shrink-0 text-[11px] font-semibold text-slate-500">
                İlk 20&apos;de yok
              </span>
            ) : (
              <span className="shrink-0 rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] font-bold tabular-nums text-orange-700">
                #{rank.position}
              </span>
            )}
          </li>
        ))}
      </ul>
    );
  }

  function renderRankSummary(competitor: Competitor) {
    if (competitor.keywords.length === 0) {
      return <span className="text-xs text-slate-400">—</span>;
    }
    if (!serpConfigured) {
      return (
        <a
          href="https://serpapi.com/manage-api-key"
          target="_blank"
          rel="noreferrer"
          className="inline-flex max-w-[130px] items-center gap-1 text-[11px] font-semibold leading-tight text-orange-600 hover:text-orange-700"
        >
          SerpAPI anahtarı gerekli
          <ExternalLink className="w-3 h-3 shrink-0" />
        </a>
      );
    }
    const ranks = competitor.lastSnapshot?.ranks;
    if (!ranks || ranks.length === 0) {
      return <span className="text-xs text-slate-400">—</span>;
    }
    return (
      <ul className="space-y-1">
        {ranks.slice(0, 2).map((rank) => (
          <li key={rank.keyword} className="flex items-center gap-1.5">
            <span className="max-w-[110px] truncate text-[11px] text-slate-500">
              {rank.keyword}
            </span>
            <span
              className={`shrink-0 rounded-md px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${
                rank.position === null
                  ? "bg-slate-100 text-slate-500"
                  : "bg-orange-50 text-orange-700"
              }`}
            >
              {rank.position === null ? "yok" : `#${rank.position}`}
            </span>
          </li>
        ))}
        {ranks.length > 2 && (
          <li className="text-[11px] text-slate-400">
            +{ranks.length - 2} kelime daha
          </li>
        )}
      </ul>
    );
  }

  function renderDetail(competitor: Competitor) {
    const snapshot = competitor.lastSnapshot;
    if (!snapshot) {
      return (
        <p className="text-xs text-slate-500">
          Detay için önce Kontrol Et ile siteyi tarayın.
        </p>
      );
    }

    const cardClass =
      "rounded-xl border border-slate-200 bg-white px-3.5 py-3 space-y-2";

    return (
      <div className="space-y-4 border-t border-slate-200 bg-slate-50/70 px-4 py-4 sm:px-6">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              İçerik Değişiklikleri
            </h3>
            {snapshot.changes.length === 0 ? (
              <p className="text-xs text-slate-500">
                Bu kontrolde title ve description değişmedi.
              </p>
            ) : (
              <ul className="space-y-2">
                {snapshot.changes.map((change) => (
                  <li key={change.field} className={cardClass}>
                    <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                      {change.field === "title" ? "Title" : "Description"}
                    </span>
                    <p className="text-xs text-slate-500 line-through break-words">
                      {change.from ?? "(boş)"}
                    </p>
                    <p className="text-xs font-medium text-navy-900 break-words">
                      {change.to ?? "(boş)"}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-500">
              Sıralamalar
            </h3>
            {renderRanks(competitor)}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
          <div className={cardClass}>
            <span className="text-slate-500">HTTP</span>
            <p className="font-bold tabular-nums text-navy-900">
              {snapshot.status}
            </p>
          </div>
          <div className={cardClass}>
            <span className="text-slate-500">Kelime</span>
            <p className="font-bold tabular-nums text-navy-900">
              {snapshot.wordCount.toLocaleString("tr-TR")}
            </p>
          </div>
          <div className={cardClass}>
            <span className="text-slate-500">HTML</span>
            <p className="font-bold tabular-nums text-navy-900">
              {formatBytes(snapshot.htmlBytes)}
            </p>
          </div>
          <div className={cardClass}>
            <span className="text-slate-500">PageSpeed</span>
            {snapshot.pagespeed?.performanceScore !== null &&
            snapshot.pagespeed?.performanceScore !== undefined ? (
              <p className="font-bold tabular-nums text-navy-900">
                {snapshot.pagespeed.performanceScore}/100
                {snapshot.pagespeed.lcp !== null && (
                  <span className="ml-1 font-medium text-slate-500">
                    LCP {(snapshot.pagespeed.lcp / 1000).toFixed(1)} sn
                  </span>
                )}
              </p>
            ) : (
              <p className="font-medium text-slate-500">
                Anahtar yok veya API hatası
              </p>
            )}
          </div>
        </div>

        {snapshot.description && (
          <p className="text-xs text-slate-500 break-words">
            <span className="font-semibold text-slate-600">
              Meta description:
            </span>{" "}
            {snapshot.description}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/analytics" label="Analytics & SEO" />
        <AdminBreadcrumb
          items={[
            { label: "Analytics & SEO", href: "/admin/analytics" },
            { label: "Rakip Takip" },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-orange-500" />
            <span>Rakip Takip</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Rakip ana sayfalarının başlık, meta ve sıralama değişimlerini
            izleyin.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <span className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600">
            <Globe2 className="w-4 h-4 text-slate-400" />
            {competitors.length} rakip
          </span>
          <button
            type="button"
            onClick={() => void loadData(true)}
            disabled={loading || refreshing}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-bold text-navy-900 hover:bg-slate-50 transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            <RefreshCw
              className={`w-4 h-4 ${refreshing ? "animate-spin" : ""}`}
            />
            Yenile
          </button>
        </div>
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

      <form
        onSubmit={handleCreate}
        className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden"
      >
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70">
          <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
            <Plus className="w-5 h-5 text-orange-500" />
            Rakip Ekle
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Domain otomatik normalize edilir; en fazla 10 anahtar kelime takip
            edilir.
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="space-y-1.5">
              <label
                htmlFor="competitorName"
                className="text-sm font-semibold text-navy-900"
              >
                Rakip Adı
              </label>
              <input
                id="competitorName"
                type="text"
                required
                minLength={2}
                maxLength={100}
                value={form.name}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, name: e.target.value }))
                }
                placeholder="Örnek Beyin Market"
                className={inputClass}
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="competitorDomain"
                className="text-sm font-semibold text-navy-900"
              >
                Domain
              </label>
              <input
                id="competitorDomain"
                type="text"
                required
                value={form.domain}
                disabled={saving}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, domain: e.target.value }))
                }
                placeholder="rakip.com"
                className={`${inputClass} font-mono`}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="competitorKeywords"
              className="text-sm font-semibold text-navy-900"
            >
              Anahtar Kelimeler
            </label>
            <input
              id="competitorKeywords"
              type="text"
              value={form.keywords}
              disabled={saving}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, keywords: e.target.value }))
              }
              placeholder="oto beyin, ecu tamiri, şanzıman beyni"
              className={inputClass}
            />
            <p className="text-xs text-slate-500">
              Virgülle ayırın. İlk 5 kelime için Google sıralaması izlenir.
            </p>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-3">
              <label
                htmlFor="competitorNotes"
                className="text-sm font-semibold text-navy-900"
              >
                Not
              </label>
              <span className="text-xs tabular-nums text-slate-500">
                {form.notes.length}/500
              </span>
            </div>
            <textarea
              id="competitorNotes"
              rows={2}
              maxLength={500}
              value={form.notes}
              disabled={saving}
              onChange={(e) =>
                setForm((prev) => ({ ...prev, notes: e.target.value }))
              }
              placeholder="Fiyat aralığı, hedef bölge, gözlem notları..."
              className={`${inputClass} resize-y`}
            />
          </div>
        </div>

        <div className="flex items-center justify-end border-t border-slate-200 px-6 py-4 bg-slate-50/60">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Plus className="w-4 h-4" />
            )}
            {saving ? "Ekleniyor..." : "Rakip Ekle"}
          </button>
        </div>
      </form>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 bg-slate-50/70 flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-navy-900 inline-flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-orange-500" />
              Takip Listesi
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Son kontrol sonuçları ve SEO sağlık rozetleri.
            </p>
          </div>
          {loading && (
            <span className="inline-flex items-center gap-1.5 text-xs text-slate-500">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-orange-500" />
              Yükleniyor...
            </span>
          )}
        </div>

        {!loading && competitors.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Building2 className="w-6 h-6" />
            </span>
            <p className="mt-3 text-sm font-semibold text-navy-900">
              Henüz rakip eklenmedi
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Yukarıdaki formdan ilk rakibi ekleyip kontrol edin.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1120px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wide text-slate-500">
                  <th className="px-6 py-3 font-bold">Rakip</th>
                  <th className="px-4 py-3 font-bold">Kelimeler</th>
                  <th className="px-4 py-3 font-bold">Son Kontrol</th>
                  <th className="px-4 py-3 font-bold">Title</th>
                  <th className="px-4 py-3 font-bold">PageSpeed</th>
                  <th className="px-4 py-3 font-bold">SEO</th>
                  <th className="px-4 py-3 font-bold">Sıralama</th>
                  <th className="px-6 py-3 font-bold text-right">İşlem</th>
                </tr>
              </thead>
              <tbody>
                {competitors.map((competitor) => {
                  const snapshot = competitor.lastSnapshot;
                  const score = snapshot?.pagespeed?.performanceScore ?? null;
                  const isExpanded = expandedId === competitor.id;
                  const isChecking = checkingId === competitor.id;
                  const isDeleting = deletingId === competitor.id;

                  return (
                    <React.Fragment key={competitor.id}>
                      <tr className="border-b border-slate-100 align-top hover:bg-slate-50/60">
                        <td className="px-6 py-4">
                          <p className="font-semibold text-navy-900">
                            {competitor.name}
                          </p>
                          <a
                            href={competitor.domain}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-0.5 inline-flex items-center gap-1 text-xs text-slate-500 hover:text-orange-600"
                          >
                            {competitor.domain.replace(/^https?:\/\//, "")}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </td>
                        <td className="px-4 py-4">
                          {competitor.keywords.length === 0 ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <div className="flex max-w-[220px] flex-wrap gap-1">
                              {competitor.keywords.slice(0, 3).map((keyword) => (
                                <span
                                  key={keyword}
                                  className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-[11px] text-slate-600"
                                >
                                  {keyword}
                                </span>
                              ))}
                              {competitor.keywords.length > 3 && (
                                <span className="rounded-md border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-semibold text-slate-500">
                                  +{competitor.keywords.length - 3}
                                </span>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4 text-xs text-slate-600 whitespace-nowrap">
                          {formatDate(competitor.lastCheckedAt)}
                        </td>
                        <td className="px-4 py-4">
                          <p
                            className="max-w-[240px] truncate text-xs text-slate-700"
                            title={snapshot?.title ?? undefined}
                          >
                            {snapshot?.title ?? "—"}
                          </p>
                        </td>
                        <td className="px-4 py-4">
                          {score === null ? (
                            <span className="text-xs text-slate-400">—</span>
                          ) : (
                            <span
                              className={`inline-flex items-center rounded-lg border px-2 py-0.5 text-xs font-bold tabular-nums ${scoreClass(score)}`}
                            >
                              {score}
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          {!snapshot ? (
                            <span className="text-xs text-slate-400">
                              Kontrol edilmedi
                            </span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              <SeoBadge
                                ok={snapshot.hasJsonLd}
                                label={snapshot.hasJsonLd ? "JSON-LD" : "JSON-LD yok"}
                              />
                              <SeoBadge
                                ok={Boolean(snapshot.canonical)}
                                label={snapshot.canonical ? "Canonical" : "Canonical yok"}
                              />
                              <SeoBadge
                                ok={snapshot.h1Count === 1}
                                label={`H1 ×${snapshot.h1Count}`}
                              />
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          {renderRankSummary(competitor)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => void handleCheck(competitor)}
                              disabled={isChecking || deletingId !== null}
                              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-navy-900 hover:border-orange-300 hover:bg-orange-50/60 transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                            >
                              {isChecking ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3.5 h-3.5" />
                              )}
                              {isChecking ? "Kontrol ediliyor" : "Kontrol Et"}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedId(isExpanded ? null : competitor.id)
                              }
                              disabled={!snapshot}
                              aria-expanded={isExpanded}
                              aria-label={
                                isExpanded ? "Detayları kapat" : "Detayları göster"
                              }
                              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white p-2 text-slate-600 hover:bg-slate-50 transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {isExpanded ? (
                                <ChevronUp className="w-4 h-4" />
                              ) : (
                                <ChevronDown className="w-4 h-4" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDelete(competitor)}
                              disabled={isDeleting || checkingId !== null}
                              aria-label={`${competitor.name} rakibini sil`}
                              className="inline-flex items-center justify-center rounded-xl border border-slate-300 bg-white p-2 text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-[background-color,border-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                            >
                              {isDeleting ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                              ) : (
                                <Trash2 className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                      {isExpanded && (
                        <tr className="border-b border-slate-200">
                          <td colSpan={8} className="p-0">
                            {renderDetail(competitor)}
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
