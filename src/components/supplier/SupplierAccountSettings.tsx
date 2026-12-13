"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, KeyRound, Loader2, LogOut, Save, UserCog } from "lucide-react";

interface SupplierProfileForm {
  companyName: string;
  city: string;
  district: string;
  iban: string;
  specialtyBrands: string;
}

const EMPTY_FORM: SupplierProfileForm = {
  companyName: "",
  city: "",
  district: "",
  iban: "",
  specialtyBrands: "",
};

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-navy-900 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";

function formatIbanInput(raw: string): string {
  return raw
    .replace(/[^0-9a-zA-Z]/g, "")
    .toUpperCase()
    .slice(0, 26)
    .replace(/(.{4})/g, "$1 ")
    .trim();
}

function Feedback({ error, success }: { error: string | null; success: string | null }) {
  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
        {error}
      </p>
    );
  }
  if (success) {
    return (
      <p role="status" className="flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
        <CheckCircle2 className="w-3.5 h-3.5" /> {success}
      </p>
    );
  }
  return null;
}

/** Tedarikçi profil/IBAN düzenleme, şifre değiştirme ve tüm oturumları kapatma. */
export default function SupplierAccountSettings() {
  const router = useRouter();
  const [form, setForm] = useState<SupplierProfileForm>(EMPTY_FORM);
  const [initialIban, setInitialIban] = useState("");
  const [ibanPassword, setIbanPassword] = useState("");
  const [profileLoading, setProfileLoading] = useState(true);
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPassword2, setNewPassword2] = useState("");
  const [pwSaving, setPwSaving] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/supplier/profile", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data?.error || "Profil yüklenemedi.");
        if (cancelled) return;
        const p = data.profile ?? {};
        const iban = p.iban ? formatIbanInput(p.iban) : "";
        setForm({
          companyName: p.companyName ?? "",
          city: p.city ?? "",
          district: p.district ?? "",
          iban,
          specialtyBrands: Array.isArray(p.specialtyBrands) ? p.specialtyBrands.join(", ") : "",
        });
        setInitialIban(iban);
      } catch (err) {
        if (!cancelled) setProfileError(err instanceof Error ? err.message : "Profil yüklenemedi.");
      } finally {
        if (!cancelled) setProfileLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const ibanChanged = form.iban.replace(/\s/g, "") !== initialIban.replace(/\s/g, "");

  async function handleProfileSubmit(e: FormEvent) {
    e.preventDefault();
    setProfileSaving(true);
    setProfileError(null);
    setProfileSuccess(null);
    try {
      const res = await fetch("/api/supplier/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          companyName: form.companyName,
          city: form.city,
          district: form.district,
          specialtyBrands: form.specialtyBrands
            .split(",")
            .map((b) => b.trim())
            .filter(Boolean),
          iban: form.iban.replace(/\s/g, ""),
          ...(ibanChanged ? { currentPassword: ibanPassword } : {}),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Profil kaydedilemedi.");
      const iban = data.profile?.iban ? formatIbanInput(data.profile.iban) : "";
      setInitialIban(iban);
      setForm((f) => ({ ...f, iban }));
      setIbanPassword("");
      setProfileSuccess("Profil bilgileriniz kaydedildi.");
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : "Profil kaydedilemedi.");
    } finally {
      setProfileSaving(false);
    }
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);
    if (newPassword.length < 8) {
      setPwError("Yeni şifre en az 8 karakter olmalıdır.");
      return;
    }
    if (newPassword !== newPassword2) {
      setPwError("Yeni şifreler birbiriyle eşleşmiyor.");
      return;
    }
    setPwSaving(true);
    try {
      const res = await fetch("/api/supplier/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.error || "Şifre güncellenemedi.");
      setCurrentPassword("");
      setNewPassword("");
      setNewPassword2("");
      setPwSuccess(data?.message || "Şifreniz güncellendi.");
    } catch (err) {
      setPwError(err instanceof Error ? err.message : "Şifre güncellenemedi.");
    } finally {
      setPwSaving(false);
    }
  }

  async function handleLogoutAll() {
    if (!window.confirm("Bu cihaz dahil tüm cihazlardaki oturumlarınız kapatılacak. Devam edilsin mi?")) {
      return;
    }
    setLoggingOutAll(true);
    try {
      await fetch("/api/auth/logout-all", { method: "POST" });
    } finally {
      router.replace("/giris");
    }
  }

  return (
    <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      {/* Profil & IBAN */}
      <form
        onSubmit={handleProfileSubmit}
        className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-3"
        aria-labelledby="supplier-profile-title"
      >
        <div className="flex items-center gap-2">
          <UserCog className="w-4 h-4 text-orange-600" />
          <h2 id="supplier-profile-title" className="text-base font-bold text-navy-900">
            Firma Bilgileri &amp; IBAN
          </h2>
        </div>
        {profileLoading ? (
          <div className="flex items-center gap-2 text-sm text-slate-500 py-6">
            <Loader2 className="w-4 h-4 animate-spin text-orange-500" /> Yükleniyor...
          </div>
        ) : (
          <>
            <label className="block text-xs font-semibold text-slate-600">
              Firma adı
              <input
                className={`${inputClass} mt-1`}
                value={form.companyName}
                onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                required
                minLength={2}
                autoComplete="organization"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-slate-600">
                Şehir
                <input
                  className={`${inputClass} mt-1`}
                  value={form.city}
                  onChange={(e) => setForm({ ...form, city: e.target.value })}
                  required
                  minLength={2}
                />
              </label>
              <label className="block text-xs font-semibold text-slate-600">
                İlçe
                <input
                  className={`${inputClass} mt-1`}
                  value={form.district}
                  onChange={(e) => setForm({ ...form, district: e.target.value })}
                />
              </label>
            </div>
            <label className="block text-xs font-semibold text-slate-600">
              Uzman olduğunuz markalar (virgülle ayırın)
              <input
                className={`${inputClass} mt-1`}
                value={form.specialtyBrands}
                onChange={(e) => setForm({ ...form, specialtyBrands: e.target.value })}
                placeholder="Mercedes-Benz, BMW, Volkswagen"
              />
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              IBAN (hakediş ödemeleri için)
              <input
                className={`${inputClass} mt-1 font-mono`}
                value={form.iban}
                onChange={(e) => setForm({ ...form, iban: formatIbanInput(e.target.value) })}
                placeholder="TR00 0000 0000 0000 0000 0000 00"
                inputMode="text"
                autoComplete="off"
                pattern="^$|^TR[0-9 ]{24,31}$"
                title="TR ile başlayan 26 karakterlik IBAN"
              />
            </label>
            {ibanChanged && (
              <label className="block text-xs font-semibold text-slate-600">
                IBAN değişikliği için mevcut şifreniz
                <input
                  type="password"
                  className={`${inputClass} mt-1`}
                  value={ibanPassword}
                  onChange={(e) => setIbanPassword(e.target.value)}
                  autoComplete="current-password"
                  required
                />
              </label>
            )}
            <Feedback error={profileError} success={profileSuccess} />
            <button
              type="submit"
              disabled={profileSaving}
              className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-60 cursor-pointer"
            >
              {profileSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Kaydet
            </button>
          </>
        )}
      </form>

      {/* Şifre & oturumlar */}
      <div className="rounded-2xl bg-white border border-slate-200 p-5 shadow-2xs space-y-4">
        <form onSubmit={handlePasswordSubmit} className="space-y-3" aria-labelledby="supplier-password-title">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-orange-600" />
            <h2 id="supplier-password-title" className="text-base font-bold text-navy-900">
              Şifre Değiştir
            </h2>
          </div>
          <label className="block text-xs font-semibold text-slate-600">
            Mevcut şifre
            <input
              type="password"
              className={`${inputClass} mt-1`}
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Yeni şifre (en az 8 karakter)
            <input
              type="password"
              className={`${inputClass} mt-1`}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <label className="block text-xs font-semibold text-slate-600">
            Yeni şifre (tekrar)
            <input
              type="password"
              className={`${inputClass} mt-1`}
              value={newPassword2}
              onChange={(e) => setNewPassword2(e.target.value)}
              autoComplete="new-password"
              minLength={8}
              required
            />
          </label>
          <Feedback error={pwError} success={pwSuccess} />
          <button
            type="submit"
            disabled={pwSaving}
            className="inline-flex items-center gap-2 rounded-xl bg-navy-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-navy-800 disabled:opacity-60 cursor-pointer"
          >
            {pwSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            Şifreyi Güncelle
          </button>
        </form>

        <div className="border-t border-slate-100 pt-4">
          <p className="text-xs text-slate-600">
            Hesabınızın başka bir cihazda açık kaldığını düşünüyorsanız tüm oturumları kapatabilirsiniz.
          </p>
          <button
            type="button"
            onClick={handleLogoutAll}
            disabled={loggingOutAll}
            className="mt-2 inline-flex items-center gap-2 rounded-xl border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60 cursor-pointer"
          >
            {loggingOutAll ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
            Tüm Oturumları Kapat
          </button>
        </div>
      </div>
    </section>
  );
}
