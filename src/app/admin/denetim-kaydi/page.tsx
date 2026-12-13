"use client";

import React, { useCallback, useEffect, useState } from "react";
import { ChevronDown, ChevronLeft, ChevronRight, History, Loader2, RefreshCw, Search } from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface AuditItem {
  id: string;
  actorId: string | null;
  actorEmail: string | null;
  actorRole: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  ip: string | null;
  userAgent: string | null;
  createdAt: string;
}

interface AuditResponse {
  items: AuditItem[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  actions: { action: string; count: number }[];
}

const ACTION_LABELS: Record<string, string> = {
  LOGIN_SUCCESS: "Başarılı giriş",
  LOGIN_FAILURE: "Başarısız giriş",
  SETTINGS_UPDATE: "Sistem ayarı değişikliği",
  INTEGRATIONS_UPDATE: "Entegrasyon değişikliği",
  NOTIFICATION_RETRY: "Bildirim yeniden gönderimi",
  MAINTENANCE_MODE: "Bakım modu değişikliği",
  TEST_DATA_CLEANUP: "Test verisi temizliği",
};

function actionTone(action: string): string {
  if (action.includes("FAILURE") || action.includes("FAIL")) return "bg-rose-50 text-rose-700 border-rose-200";
  if (action.startsWith("LOGIN")) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  return "bg-sky-50 text-sky-700 border-sky-200";
}

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  dateStyle: "short",
  timeStyle: "medium",
});

function ChangeTable({ before, after }: { before: AuditItem["before"]; after: AuditItem["after"] }) {
  const keys = Array.from(new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})]));
  if (keys.length === 0) return <p className="text-xs text-slate-500">Ayrıntı yok.</p>;
  const show = (v: unknown) =>
    v === undefined ? "—" : typeof v === "string" ? v || "(boş)" : JSON.stringify(v);
  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="text-left text-slate-500">
          <th className="py-1 pr-3 font-semibold">Alan</th>
          <th className="py-1 pr-3 font-semibold">Önce</th>
          <th className="py-1 font-semibold">Sonra</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k} className="border-t border-slate-100 align-top">
            <td className="py-1 pr-3 font-mono text-slate-700">{k}</td>
            <td className="py-1 pr-3 text-slate-600 break-all">{show(before?.[k])}</td>
            <td className="py-1 text-navy-950 break-all">{show(after?.[k])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export default function AdminAuditLogPage() {
  const [data, setData] = useState<AuditResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [query, setQuery] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [expanded, setExpanded] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: String(page), pageSize: "50" });
      if (action) params.set("action", action);
      if (appliedQuery) params.set("q", appliedQuery);
      const res = await fetch(`/api/admin/audit?${params}`, { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.error || "Denetim kaydı yüklenemedi.");
        return;
      }
      setData(json as AuditResponse);
    } catch {
      setError("Denetim kaydı yüklenirken bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }, [page, action, appliedQuery]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb items={[{ label: "Sistem" }, { label: "Denetim Kaydı" }]} />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <History className="w-6 h-6 text-orange-500" />
            <span>Denetim Kaydı</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Ayar değişiklikleri, entegrasyon güncellemeleri ve giriş denemeleri. Gizli değerler kaydedilmez.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-200 bg-white text-sm font-semibold text-slate-700 hover:bg-slate-50 active:scale-[0.97] cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Yenile
        </button>
      </div>

      <form
        className="flex flex-col sm:flex-row gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          setPage(1);
          setAppliedQuery(query.trim());
        }}
      >
        <label className="sr-only" htmlFor="audit-action">İşlem türü</label>
        <select
          id="audit-action"
          value={action}
          onChange={(e) => {
            setPage(1);
            setAction(e.target.value);
          }}
          className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
        >
          <option value="">Tüm işlemler</option>
          {(data?.actions ?? []).map((a) => (
            <option key={a.action} value={a.action}>
              {ACTION_LABELS[a.action] ?? a.action} ({a.count})
            </option>
          ))}
        </select>
        <div className="relative flex-1">
          <label className="sr-only" htmlFor="audit-q">Ara</label>
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            id="audit-q"
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="E-posta, kayıt no, IP..."
            className="w-full pl-9 pr-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <button
          type="submit"
          className="px-4 py-2 rounded-xl bg-navy-950 text-white text-sm font-semibold active:scale-[0.97] cursor-pointer"
        >
          Ara
        </button>
      </form>

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {error ? (
          <div className="p-6 text-sm text-rose-700">{error}</div>
        ) : loading && !data ? (
          <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
            <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
            <span>Yükleniyor...</span>
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-6 text-sm text-slate-500">Kayıt bulunamadı.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-semibold">Zaman</th>
                  <th className="px-4 py-2.5 font-semibold">İşlem</th>
                  <th className="px-4 py-2.5 font-semibold">Kullanıcı</th>
                  <th className="px-4 py-2.5 font-semibold">Kayıt</th>
                  <th className="px-4 py-2.5 font-semibold">IP</th>
                  <th className="px-4 py-2.5"><span className="sr-only">Ayrıntı</span></th>
                </tr>
              </thead>
              <tbody>
                {data.items.map((item) => {
                  const open = expanded === item.id;
                  return (
                    <React.Fragment key={item.id}>
                      <tr className="border-t border-slate-100 align-top">
                        <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                          {dateFormatter.format(new Date(item.createdAt))}
                        </td>
                        <td className="px-4 py-2.5">
                          <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-semibold ${actionTone(item.action)}`}>
                            {ACTION_LABELS[item.action] ?? item.action}
                          </span>
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {item.actorEmail ?? "—"}
                          {item.actorRole && (
                            <span className="ml-1 text-[11px] text-slate-400">({item.actorRole})</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {item.entity}
                          {item.entityId && (
                            <span className="ml-1 font-mono text-[11px] text-slate-400">{item.entityId}</span>
                          )}
                        </td>
                        <td className="px-4 py-2.5 font-mono text-xs text-slate-500">{item.ip ?? "—"}</td>
                        <td className="px-4 py-2.5 text-right">
                          <button
                            type="button"
                            onClick={() => setExpanded(open ? null : item.id)}
                            aria-expanded={open}
                            aria-controls={`audit-detail-${item.id}`}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600 hover:text-navy-950 cursor-pointer"
                          >
                            Ayrıntı
                            <ChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? "rotate-180" : ""}`} />
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr id={`audit-detail-${item.id}`} className="bg-slate-50/60">
                          <td colSpan={6} className="px-4 py-3">
                            <ChangeTable before={item.before} after={item.after} />
                            {item.userAgent && (
                              <p className="mt-2 text-[11px] text-slate-400 break-all">{item.userAgent}</p>
                            )}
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

        {data && data.totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-xs text-slate-600">
            <span>
              Toplam {data.total} kayıt · Sayfa {data.page}/{data.totalPages}
            </span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                aria-label="Önceki sayfa"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
                aria-label="Sonraki sayfa"
                className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 disabled:opacity-40 cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
