"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, RefreshCw, RotateCcw, X } from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { useLiveRefresh } from "@/lib/useLiveRefresh";
import { formatTRY } from "@/types/domain";

type ReturnState = "REQUESTED" | "APPROVED" | "REJECTED" | "REFUNDED";

interface ReturnRow {
  id: string;
  orderNo: string;
  amount: number;
  paymentStatus: string;
  returnState: ReturnState;
  reason: string | null;
  adminNote: string | null;
  requestedAt: string;
  decidedAt: string | null;
  code: string;
  customerName: string | null;
  customerPhone: string;
  partCode: string | null;
}

interface ReturnsResponse {
  items: ReturnRow[];
  counts: Record<ReturnState, number>;
}

type Feedback = { type: "success" | "error"; text: string };

const STATE_LABELS: Record<ReturnState, string> = {
  REQUESTED: "Bekliyor",
  APPROVED: "Onaylandı",
  REJECTED: "Reddedildi",
  REFUNDED: "İade Edildi",
};
const STATE_CLASSES: Record<ReturnState, string> = {
  REQUESTED: "bg-amber-50 text-amber-700 border-amber-200",
  APPROVED: "bg-sky-50 text-sky-700 border-sky-200",
  REJECTED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-emerald-50 text-emerald-700 border-emerald-200",
};

const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.97]";
const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold shadow-xs transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.97]";

const dateFormatter = new Intl.DateTimeFormat("tr-TR", { day: "2-digit", month: "2-digit", year: "numeric" });

export default function ReturnsPage() {
  const [data, setData] = useState<ReturnsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [filter, setFilter] = useState<"ALL" | ReturnState>("ALL");
  const [notes, setNotes] = useState<Record<string, string>>({});

  const load = useCallback(
    async (silent = false) => {
      if (silent) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await fetch(`/api/admin/returns?status=${filter}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "İadeler yüklenemedi.");
          return;
        }
        setData(json as ReturnsResponse);
        setError(null);
      } catch {
        setError("Sunucu ile bağlantı kurulamadı.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filter]
  );

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(() => void load(true));

  async function act(row: ReturnRow, action: "approve" | "reject" | "note") {
    const note = (notes[row.id] ?? "").trim();
    if (action === "reject" && !note) {
      setFeedback({ type: "error", text: "Red için gerekçe (not) yazın." });
      return;
    }
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/returns/${row.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note: note || undefined }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "İşlem başarısız." });
        return;
      }
      setFeedback({ type: "success", text: `${row.orderNo} için işlem kaydedildi.` });
      setNotes((n) => ({ ...n, [row.id]: "" }));
      await load(true);
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  async function refund(row: ReturnRow) {
    if (!window.confirm(`${row.orderNo} için ${formatTRY(row.amount)} tutarında ödeme iadesi yapılsın mı? Sipariş iptal edilir.`)) return;
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/orders/${row.id}/refund`, { method: "POST" });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "İade yapılamadı." });
        return;
      }
      setFeedback({ type: "success", text: `${row.orderNo} için ${formatTRY(json.refundAmount ?? row.amount)} iade edildi.` });
      await load(true);
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  const items = data?.items ?? [];
  const counts = data?.counts;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/siparisler" label="Siparişler" />
        <AdminBreadcrumb
          items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "İadeler" }]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <RotateCcw className="w-6 h-6 text-orange-500" />
            <span>İadeler</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Müşteri iade (RMA) talepleri: onayla, reddet, not ekle ve ödeme iadesini başlat.
          </p>
        </div>
        <button type="button" onClick={() => void load(true)} disabled={refreshing} className={`${SECONDARY_BTN} !px-4 !py-2.5 !text-sm self-start sm:self-auto`}>
          <RefreshCw className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`} />
          <span>Yenile</span>
        </button>
      </div>

      <div role="tablist" aria-label="İade durumu" className="flex flex-wrap gap-2">
        {(["ALL", "REQUESTED", "APPROVED", "REJECTED", "REFUNDED"] as const).map((key) => (
          <button
            key={key}
            role="tab"
            aria-selected={filter === key}
            type="button"
            onClick={() => setFilter(key)}
            className={`px-3 py-1.5 rounded-xl border text-xs font-bold cursor-pointer ${
              filter === key ? "bg-navy-900 text-white border-navy-900" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
            }`}
          >
            {key === "ALL" ? "Tümü" : `${STATE_LABELS[key]}${counts ? ` (${counts[key]})` : ""}`}
          </button>
        ))}
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-start gap-2 ${
            feedback.type === "success" ? "bg-emerald-50 text-emerald-900 border-emerald-200" : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {feedback.type === "success" ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <X className="w-4 h-4 shrink-0 mt-0.5" />}
          <span>{feedback.text}</span>
        </div>
      )}
      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</div>
      )}

      <section className="space-y-3">
        {loading && !data ? (
          <p className="text-center text-sm text-slate-500 py-8">Yükleniyor...</p>
        ) : items.length === 0 ? (
          <p className="bg-white rounded-2xl border border-slate-200 px-4 py-8 text-center text-sm text-slate-500">İade talebi yok.</p>
        ) : (
          items.map((row) => {
            const busy = busyId === row.id;
            const open = row.returnState === "REQUESTED" || row.returnState === "APPROVED";
            return (
              <article key={row.id} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-bold text-navy-900">
                      {row.orderNo} <span className="font-mono text-xs font-normal text-slate-500">· {row.code}</span>
                    </p>
                    <p className="text-xs text-slate-500">
                      {row.customerName || "İsimsiz"} · {row.customerPhone} · {row.partCode ?? "—"} · {dateFormatter.format(new Date(row.requestedAt))}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold tabular-nums text-navy-900">{formatTRY(row.amount)}</span>
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATE_CLASSES[row.returnState]}`}>
                      {STATE_LABELS[row.returnState]}
                    </span>
                  </div>
                </div>
                <p className="text-sm text-slate-700">
                  <span className="font-semibold">Gerekçe:</span> {row.reason || "Belirtilmemiş"}
                </p>
                {row.adminNote && (
                  <p className="text-sm text-slate-700">
                    <span className="font-semibold">Not:</span> {row.adminNote}
                  </p>
                )}
                {open && (
                  <div className="flex flex-col sm:flex-row gap-2 sm:items-center">
                    <input
                      aria-label={`${row.orderNo} not`}
                      value={notes[row.id] ?? ""}
                      onChange={(e) => setNotes((n) => ({ ...n, [row.id]: e.target.value }))}
                      placeholder="Not / red gerekçesi..."
                      className="flex-1 px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500"
                    />
                    <div className="flex flex-wrap gap-2">
                      <button type="button" disabled={busy} onClick={() => void act(row, "note")} className={SECONDARY_BTN}>Not Kaydet</button>
                      {row.returnState === "REQUESTED" && (
                        <>
                          <button type="button" disabled={busy} onClick={() => void act(row, "reject")} className={SECONDARY_BTN + " text-rose-700"}>Reddet</button>
                          <button type="button" disabled={busy} onClick={() => void act(row, "approve")} className={PRIMARY_BTN}>Onayla</button>
                        </>
                      )}
                      {row.returnState === "APPROVED" && (
                        <button type="button" disabled={busy} onClick={() => void refund(row)} className={PRIMARY_BTN}>Ödemeyi İade Et</button>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })
        )}
      </section>
    </div>
  );
}
