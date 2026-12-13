"use client";

import React, { useCallback, useEffect, useState } from "react";
import { AlertTriangle, Loader2, Trash2 } from "lucide-react";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { CLEANUP_CATEGORIES } from "@/lib/test-data-cleanup-meta";

interface Preview {
  counts: Record<string, number>;
  details: Record<string, number>;
  real: { payments: number; invoices: number };
  protectedInfo: string[];
}

export default function TestCleanupPage() {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [phrase, setPhrase] = useState("");
  const [typed, setTyped] = useState("");
  const [selected, setSelected] = useState<Set<string>>(
    new Set(CLEANUP_CATEGORIES.filter((c) => c.defaultOn).map((c) => c.key))
  );
  const [ackReal, setAckReal] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    const res = await fetch("/api/admin/test-data", { cache: "no-store" });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ ok: false, text: data.error || "Önizleme alınamadı." });
      return;
    }
    setPreview(data.preview);
    setPhrase(data.confirmPhrase);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const hasReal =
    !!preview && selected.has("inquiries") && (preview.real.payments > 0 || preview.real.invoices > 0);
  const canRun =
    !busy && selected.size > 0 && typed.trim() === phrase && (!hasReal || ackReal);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/test-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          categories: [...selected],
          confirm: typed,
          acknowledgeReal: ackReal,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "Temizlik başarısız." });
        return;
      }
      const total = Object.values(data.deleted as Record<string, number>).reduce((a, b) => a + b, 0);
      setMsg({ ok: true, text: `Temizlendi: toplam ${total} kayıt silindi.` });
      setTyped("");
      setAckReal(false);
      await load();
    } catch {
      setMsg({ ok: false, text: "Bağlantı hatası oluştu." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <AdminBreadcrumb items={[{ label: "Sistem" }, { label: "Test Verisi Temizleme" }]} />
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
          <Trash2 className="w-6 h-6 text-rose-500" />
          <span>Test Verisi Temizleme</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Canlıya geçmeden önce test ve örnek kayıtları siler. Bu işlemin geri dönüşü yoktur.
        </p>
      </div>

      {!preview ? (
        <Loader2 className="w-5 h-5 animate-spin text-slate-400" />
      ) : (
        <>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-2">
            <h2 className="text-sm font-bold text-navy-900">Silinecek kayıtlar (önizleme)</h2>
            {CLEANUP_CATEGORIES.map((c) => (
              <label key={c.key} className="flex items-start gap-3 text-sm cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-1 h-4 w-4 accent-rose-500"
                  checked={selected.has(c.key)}
                  onChange={(e) =>
                    setSelected((prev) => {
                      const next = new Set(prev);
                      if (e.target.checked) next.add(c.key);
                      else next.delete(c.key);
                      return next;
                    })
                  }
                />
                <span className="flex-1">{c.label}</span>
                <span className="font-bold tabular-nums">{preview.counts[c.key] ?? 0}</span>
              </label>
            ))}
            {selected.has("inquiries") && (
              <p className="text-xs text-slate-500">
                Ayrıntı: {preview.details.orders} sipariş, {preview.details.offers} teklif,{" "}
                {preview.details.payments} ödeme, {preview.details.refunds} iade,{" "}
                {preview.details.testLab} test kaydı, {preview.details.ledger} cari hareket. Tedarikçi
                bakiyeleri ve fatura sayacı sıfırlanır.
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-bold mb-1">Korunanlar (silinmez)</p>
            <ul className="list-disc pl-5 space-y-0.5">
              {preview.protectedInfo.map((t) => (
                <li key={t}>{t}</li>
              ))}
            </ul>
          </div>

          {hasReal && (
            <label className="flex items-start gap-3 rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900 cursor-pointer">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <span className="flex-1">
                <b>Dikkat:</b> {preview.real.payments} gerçek (iyzico) ödeme ve {preview.real.invoices} canlı
                e-fatura kaydı var. Bunların da silineceğini anlıyorum.
                <input
                  type="checkbox"
                  className="ml-2 h-4 w-4 accent-rose-500 align-middle"
                  checked={ackReal}
                  onChange={(e) => setAckReal(e.target.checked)}
                />
              </span>
            </label>
          )}

          <div className="rounded-2xl border border-rose-200 bg-white p-4 space-y-3">
            <label className="block text-xs font-semibold text-slate-600">
              Onaylamak için <b>{phrase}</b> yazın
              <input
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-500/20"
                autoComplete="off"
              />
            </label>
            <button
              type="button"
              disabled={!canRun}
              onClick={run}
              className="rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-40 cursor-pointer"
            >
              {busy ? "Siliniyor..." : "Seçilenleri kalıcı olarak sil"}
            </button>
            {msg && (
              <p role="status" className={`text-sm font-medium ${msg.ok ? "text-emerald-700" : "text-rose-600"}`}>
                {msg.text}
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
