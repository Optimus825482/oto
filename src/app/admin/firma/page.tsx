"use client";

import React, { useEffect, useState } from "react";
import { Building2 } from "lucide-react";
import { DEFAULT_COMPANY_INFO, type CompanyInfo } from "@/lib/company-info";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

const FIELDS: { key: keyof CompanyInfo; label: string; type?: string; required?: boolean }[] = [
  { key: "companyName", label: "Firma Adı", required: true },
  { key: "companyAddress", label: "Adres", required: true },
  { key: "companyPhone", label: "Telefon", type: "tel", required: true },
  { key: "companyEmail", label: "E-Posta (boş bırakılabilir)", type: "email" },
  { key: "workingHours", label: "Çalışma Saatleri" },
];

export default function CompanyPage() {
  const [form, setForm] = useState<CompanyInfo>(DEFAULT_COMPANY_INFO);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    fetch("/api/admin/company", { cache: "no-store" })
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error);
        setForm(data.company);
        setLoaded(true);
      })
      .catch(() => setMessage({ ok: false, text: "Firma bilgileri alınamadı." }));
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const res = await fetch("/api/admin/company", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      setMessage(
        res.ok
          ? { ok: true, text: "Kaydedildi." }
          : { ok: false, text: data.error || "Kaydedilemedi." }
      );
    } catch {
      setMessage({ ok: false, text: "Bağlantı hatası oluştu." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/ayarlar" label="Entegrasyonlar" />
        <AdminBreadcrumb items={[{ label: "Sistem", href: "/admin/ayarlar" }, { label: "Firma Bilgileri" }]} />
      </div>
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
          <Building2 className="w-6 h-6 text-orange-500" />
          <span>Firma Bilgileri</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Sitenin alt kısmında, müşteri mesajlarında ve tedarikçi sevk
          etiketlerinde kullanılır.
        </p>
      </div>
      <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-xs font-semibold text-slate-600">
            {f.label}
            <input
              type={f.type ?? "text"}
              required={f.required}
              value={form[f.key]}
              onChange={(e) => setForm((prev) => ({ ...prev, [f.key]: e.target.value }))}
              className="mt-1 block w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20"
            />
          </label>
        ))}
        <div className="flex items-center gap-3">
          <button
            type="submit"
            disabled={!loaded || saving}
            className="rounded-xl bg-orange-500 px-4 py-2.5 text-sm font-bold text-white transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
          >
            {saving ? "Kaydediliyor..." : "Kaydet"}
          </button>
          {message && (
            <p role="status" className={`text-sm font-medium ${message.ok ? "text-emerald-700" : "text-rose-600"}`}>
              {message.text}
            </p>
          )}
        </div>
      </form>
    </div>
  );
}
