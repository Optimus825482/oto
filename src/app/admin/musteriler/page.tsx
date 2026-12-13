"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Building2, ChevronDown, ChevronUp, RefreshCw, Search, Users } from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { INQUIRY_STATUS_LABELS, formatTRY } from "@/types/domain";

interface CustomerRow {
  key: string;
  name: string | null;
  phone: string;
  email: string | null;
  isB2B: boolean;
  inquiryCount: number;
  orderCount: number;
  totalRevenue: number;
  lastActivityAt: string;
  history: {
    code: string;
    partCode: string | null;
    status: string;
    createdAt: string;
    orderNo: string | null;
    amount: number | null;
  }[];
}

interface CustomersResponse {
  items: CustomerRow[];
  total: number;
  page: number;
  totalPages: number;
  totals: { customers: number; b2b: number; revenue: number };
}

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.97]";

const dateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });

export default function CustomersPage() {
  const [data, setData] = useState<CustomersResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [type, setType] = useState<"ALL" | "B2B" | "INDIVIDUAL">("ALL");
  const [page, setPage] = useState(1);
  const [openKey, setOpenKey] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQ(q.trim()), 350);
    return () => clearTimeout(t);
  }, [q]);

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const params = new URLSearchParams({ page: String(page), limit: "20" });
        if (debouncedQ) params.set("q", debouncedQ);
        if (type !== "ALL") params.set("type", type);
        const res = await fetch(`/api/admin/customers?${params}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Müşteriler yüklenemedi.");
          return;
        }
        setData(json as CustomersResponse);
        setError(null);
      } catch {
        setError("Sunucu ile bağlantı kurulamadı.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, type, page]
  );

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(() => void load(true));

  const items = data?.items ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/talepler" label="Talepler" />
        <AdminBreadcrumb
          items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "Müşteriler" }]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Users className="w-6 h-6 text-orange-500" />
            <span>Müşteriler</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Talep ve siparişlerden türetilen müşteri listesi; telefon numarasına göre birleştirilir.
          </p>
        </div>
        <button type="button" onClick={() => void load(true)} disabled={refreshing} className={`${SECONDARY_BTN} self-start sm:self-auto`}>
          <RefreshCw className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`} />
          <span>Yenile</span>
        </button>
      </div>

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          { label: "Müşteri", value: data ? String(data.totals.customers) : "—" },
          { label: "B2B / Kurumsal", value: data ? String(data.totals.b2b) : "—" },
          { label: "Toplam Ciro", value: data ? formatTRY(data.totals.revenue) : "—" },
        ].map((k) => (
          <div key={k.label} className="bg-white rounded-2xl border border-slate-200 p-4">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">{k.label}</p>
            <p className="text-2xl font-extrabold tabular-nums text-navy-900 mt-1">{k.value}</p>
          </div>
        ))}
      </section>

      <section className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2">
          <label htmlFor="cust-search" className="block text-xs font-bold text-navy-900 mb-1">Ara</label>
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              id="cust-search"
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
              placeholder="Ad, telefon, e-posta veya talep kodu..."
              className={`${INPUT} pl-9`}
            />
          </div>
        </div>
        <div>
          <label htmlFor="cust-type" className="block text-xs font-bold text-navy-900 mb-1">Tür</label>
          <select id="cust-type" value={type} onChange={(e) => { setType(e.target.value as typeof type); setPage(1); }} className={`${INPUT} bg-white cursor-pointer`}>
            <option value="ALL">Tümü</option>
            <option value="B2B">B2B / Kurumsal</option>
            <option value="INDIVIDUAL">Bireysel</option>
          </select>
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 divide-y divide-slate-100">
        {loading && !data ? (
          <p className="px-4 py-8 text-center text-slate-500 text-sm">Yükleniyor...</p>
        ) : items.length === 0 ? (
          <p className="px-4 py-8 text-center text-slate-500 text-sm">Müşteri bulunamadı.</p>
        ) : (
          items.map((c) => {
            const open = openKey === c.key;
            return (
              <div key={c.key}>
                <button
                  type="button"
                  onClick={() => setOpenKey(open ? null : c.key)}
                  aria-expanded={open}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-50 cursor-pointer"
                >
                  <span className="min-w-0">
                    <span className="flex items-center gap-2 font-semibold text-navy-900">
                      {c.name || "İsimsiz müşteri"}
                      {c.isB2B && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-orange-200 bg-orange-50 px-2 py-0.5 text-[11px] font-bold text-orange-700">
                          <Building2 className="w-3 h-3" /> B2B
                        </span>
                      )}
                    </span>
                    <span className="block text-xs text-slate-500 truncate">
                      {c.phone}{c.email ? ` · ${c.email}` : ""}
                    </span>
                  </span>
                  <span className="flex items-center gap-4 shrink-0 text-right">
                    <span className="text-xs text-slate-500">{c.inquiryCount} talep · {c.orderCount} sipariş</span>
                    <span className="font-bold tabular-nums text-navy-900">{formatTRY(c.totalRevenue)}</span>
                    {open ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
                  </span>
                </button>
                {open && (
                  <div className="bg-slate-50 px-4 py-3 overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="text-left text-slate-500">
                          <th className="py-1 pr-3">Tarih</th>
                          <th className="py-1 pr-3">Talep</th>
                          <th className="py-1 pr-3">Parça</th>
                          <th className="py-1 pr-3">Sipariş</th>
                          <th className="py-1 pr-3">Durum</th>
                          <th className="py-1 text-right">Tutar</th>
                        </tr>
                      </thead>
                      <tbody>
                        {c.history.map((h) => (
                          <tr key={h.code} className="border-t border-slate-200">
                            <td className="py-1.5 pr-3">{dateFormatter.format(new Date(h.createdAt))}</td>
                            <td className="py-1.5 pr-3 font-mono">{h.code}</td>
                            <td className="py-1.5 pr-3">{h.partCode ?? "—"}</td>
                            <td className="py-1.5 pr-3">{h.orderNo ?? "—"}</td>
                            <td className="py-1.5 pr-3">{INQUIRY_STATUS_LABELS[h.status] ?? h.status}</td>
                            <td className="py-1.5 text-right tabular-nums">{h.amount !== null ? formatTRY(h.amount) : "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            );
          })
        )}
      </section>

      {data && data.totalPages > 1 && (
        <div className="flex items-center justify-between">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className={SECONDARY_BTN}>Önceki</button>
          <span className="text-xs font-semibold text-slate-500">Sayfa {data.page} / {data.totalPages}</span>
          <button type="button" disabled={page >= data.totalPages} onClick={() => setPage(page + 1)} className={SECONDARY_BTN}>Sonraki</button>
        </div>
      )}
    </div>
  );
}
