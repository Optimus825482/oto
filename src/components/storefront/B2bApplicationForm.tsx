"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { AlertCircle, CheckCircle2, Loader2, Send } from "lucide-react";

const inputClass =
  "mt-1 w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";

interface FormState {
  companyName: string;
  taxNumber: string;
  contactName: string;
  phone: string;
  email: string;
  city: string;
  note: string;
  website: string; // honeypot
}

const EMPTY: FormState = {
  companyName: "",
  taxNumber: "",
  contactName: "",
  phone: "",
  email: "",
  city: "",
  note: "",
  website: "",
};

export function B2bApplicationForm() {
  const [form, setForm] = useState<FormState>(EMPTY);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  const set = (key: keyof FormState) => (value: string) =>
    setForm((f) => ({ ...f, [key]: value }));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (form.phone.replace(/\D/g, "").length < 10) {
      setError("Lütfen geçerli bir telefon numarası giriniz.");
      return;
    }
    if (form.taxNumber && !/^\d{10,11}$/.test(form.taxNumber.trim())) {
      setError("Vergi no 10 (VKN) veya 11 (TCKN) haneli olmalıdır.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/applications/b2b", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          companyName: form.companyName.trim(),
          taxNumber: form.taxNumber.trim(),
          contactName: form.contactName.trim(),
          phone: form.phone.trim(),
          email: form.email.trim(),
          city: form.city.trim(),
          note: form.note.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data?.error || "Başvuru gönderilemedi.");
        return;
      }
      setSubmitted(true);
    } catch {
      setError("Sunucuyla iletişim kurulamadı. Lütfen tekrar deneyiniz.");
    } finally {
      setSubmitting(false);
    }
  }

  if (submitted) {
    return (
      <div role="status" className="rounded-3xl bg-white border border-emerald-200 p-8 text-center space-y-2">
        <CheckCircle2 className="w-10 h-10 mx-auto text-emerald-600" />
        <h2 className="text-lg font-bold text-navy-900">Başvurunuz alındı</h2>
        <p className="text-sm text-slate-600">
          Ekibimiz bilgilerinizi inceleyip en kısa sürede sizinle iletişime geçecek.
        </p>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="relative bg-white rounded-3xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-4"
    >
      <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
        <label>
          Web sitesi (boş bırakın)
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            value={form.website}
            onChange={(e) => set("website")(e.target.value)}
          />
        </label>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <label className="block text-xs font-semibold text-slate-700">
          Firma / servis adı *
          <input className={inputClass} value={form.companyName} onChange={(e) => set("companyName")(e.target.value)} required minLength={2} autoComplete="organization" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Vergi no (VKN / TCKN)
          <input className={inputClass} value={form.taxNumber} onChange={(e) => set("taxNumber")(e.target.value.replace(/\D/g, "").slice(0, 11))} inputMode="numeric" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Yetkili ad soyad *
          <input className={inputClass} value={form.contactName} onChange={(e) => set("contactName")(e.target.value)} required minLength={2} autoComplete="name" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Cep telefonu *
          <input className={inputClass} value={form.phone} onChange={(e) => set("phone")(e.target.value)} required type="tel" inputMode="tel" autoComplete="tel" placeholder="05xx xxx xx xx" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          E-posta
          <input className={inputClass} value={form.email} onChange={(e) => set("email")(e.target.value)} type="email" autoComplete="email" />
        </label>
        <label className="block text-xs font-semibold text-slate-700">
          Şehir *
          <input className={inputClass} value={form.city} onChange={(e) => set("city")(e.target.value)} required minLength={2} autoComplete="address-level1" />
        </label>
      </div>
      <label className="block text-xs font-semibold text-slate-700">
        Not (aylık ihtiyaç, uzman olduğunuz markalar vb.)
        <textarea className={`${inputClass} min-h-24`} value={form.note} onChange={(e) => set("note")(e.target.value)} maxLength={2000} />
      </label>

      <p className="text-xs text-slate-600 leading-relaxed">
        Başvurunuzu göndererek{" "}
        <Link
          href="/kvkk"
          className="font-semibold text-navy-900 underline underline-offset-2 hover:text-orange-600"
        >
          KVKK Aydınlatma Metni
        </Link>
        &rsquo;ni okuduğunuzu kabul etmiş olursunuz.
      </p>

      <button
        type="submit"
        disabled={submitting}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-600 px-5 py-3 text-sm font-semibold text-white hover:bg-orange-700 transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer"
      >
        {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
        Başvuruyu Gönder
      </button>
    </form>
  );
}
