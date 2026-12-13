"use client";

import React, { useEffect, useState } from "react";
import { LayoutTemplate } from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

type ContentKey =
  | "hero.title"
  | "hero.subtitle"
  | "hero.badges"
  | "catalog.title"
  | "catalog.subtitle"
  | "maintenance.enabled"
  | "maintenance.title"
  | "maintenance.message";

interface ContentField {
  key: ContentKey;
  label: string;
  textarea?: boolean;
  hint?: string;
}

const FIELDS: ContentField[] = [
  { key: "hero.title", label: "Hero başlık" },
  { key: "hero.subtitle", label: "Hero açıklama", textarea: true },
  {
    key: "hero.badges",
    label: "Hero rozetleri",
    hint: "Virgülle ayırın. Örn: Test edilmiş parça,E-fatura ve test sertifikası",
  },
  { key: "catalog.title", label: "Katalog başlığı" },
  { key: "catalog.subtitle", label: "Katalog açıklama", textarea: true },
];

const MAINTENANCE_FIELDS: ContentField[] = [
  { key: "maintenance.title", label: "Kapalıyken gösterilen başlık" },
  {
    key: "maintenance.message",
    label: "Kapalıyken gösterilen açıklama",
    textarea: true,
  },
];

const EMPTY_CONTENT: Record<ContentKey, string> = {
  "hero.title": "",
  "hero.subtitle": "",
  "hero.badges": "",
  "catalog.title": "",
  "catalog.subtitle": "",
  "maintenance.enabled": "1",
  "maintenance.title": "",
  "maintenance.message": "",
};

export default function PageContentAdminPage() {
  const [form, setForm] = useState<Record<ContentKey, string>>(EMPTY_CONTENT);
  const [loadedContent, setLoadedContent] =
    useState<Record<ContentKey, string>>(EMPTY_CONTENT);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  useEffect(() => {
    fetch("/api/admin/content", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        const content: Record<ContentKey, string> = {
          ...EMPTY_CONTENT,
          ...(data.content ?? {}),
        };
        setForm(content);
        setLoadedContent(content);
        setLoaded(true);
      })
      .catch(() => setMessage({ ok: false, text: "Sayfa içerikleri alınamadı." }));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/content", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: form }),
      });
      const data = await res.json();
      if (!res.ok) {
        setMessage({ ok: false, text: data.error || "Kaydedilemedi." });
        return;
      }
      const content: Record<ContentKey, string> = {
        ...EMPTY_CONTENT,
        ...(data.content ?? {}),
      };
      setForm(content);
      setLoadedContent(content);
      setMessage({ ok: true, text: "Sayfa içerikleri kaydedildi." });
    } catch {
      setMessage({ ok: false, text: "Bağlantı hatası oluştu." });
    } finally {
      setSaving(false);
    }
  }

  function handleReset() {
    setForm(loadedContent);
    setMessage(null);
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/urunler" label="Ürün & Stok" />
        <AdminBreadcrumb
          items={[
            { label: "İçerik Yönetimi" },
            { label: "Ürün & Stok", href: "/admin/urunler" },
            { label: "Sayfa İçerikleri" },
          ]}
        />
      </div>

      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
          <LayoutTemplate className="w-6 h-6 text-orange-500" />
          <span>Sayfa İçerikleri</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Vitrin metinleri burada düzenlenir; ürün kartları Ürün &amp; Stok
          bölümünden gelir.
        </p>
      </div>
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
      >
        {FIELDS.map((f) => (
          <label
            key={f.key}
            className="block text-xs font-semibold text-slate-600"
          >
            {f.label}
            {f.textarea ? (
              <textarea
                required
                rows={3}
                value={form[f.key]}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
            ) : (
              <input
                type="text"
                required
                value={form[f.key]}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                }
                className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
              />
            )}
            {f.hint && (
              <span className="mt-1 block text-[11px] font-normal text-slate-400">
                {f.hint}
              </span>
            )}
          </label>
        ))}
        <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-3">
          <label className="flex items-start gap-3 text-sm font-semibold text-navy-900 cursor-pointer">
            <input
              type="checkbox"
              checked={form["maintenance.enabled"] !== "0"}
              onChange={(e) =>
                setForm((prev) => ({
                  ...prev,
                  "maintenance.enabled": e.target.checked ? "1" : "0",
                }))
              }
              className="mt-0.5 h-4 w-4 accent-orange-500"
            />
            <span>
              Uygulamayı geçici olarak kapat
              <span className="block text-xs font-normal text-slate-600">
                Açıkken ziyaretçiler “Kısa bir süre sonra yayındayız” sayfasını
                görür. Admin paneli, giriş ve tedarikçi paneli çalışmaya devam
                eder. Varsayılan: kapalı (yayına almak için işareti kaldırıp
                kaydedin).
              </span>
            </span>
          </label>
          {MAINTENANCE_FIELDS.map((f) => (
            <label
              key={f.key}
              className="block text-xs font-semibold text-slate-600"
            >
              {f.label}
              {f.textarea ? (
                <textarea
                  rows={3}
                  value={form[f.key]}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
              ) : (
                <input
                  type="text"
                  value={form[f.key]}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                  className="mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
                />
              )}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={!loaded || saving}
            className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
          >
            {saving ? "Kaydediliyor..." : "Kaydet"}
          </button>
          <button
            type="button"
            onClick={handleReset}
            disabled={!loaded || saving}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-bold text-navy-900 transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
          >
            Değişiklikleri Geri Al
          </button>
          {message && (
            <p
              role="status"
              className={`text-sm font-medium ${
                message.ok ? "text-emerald-700" : "text-rose-600"
              }`}
            >
              {message.text}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
