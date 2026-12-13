"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  Loader2,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition-colors";
const iconClass =
  "w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none";
const labelClass = "block text-sm font-semibold text-navy-900";
const COOLDOWN = 60;

async function post(url: string, body: unknown) {
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error || "İşlem tamamlanamadı.");
  return data;
}

export default function KayitPage() {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  async function sendCode() {
    await post("/api/inquiries/verify/start", { phone: phone.trim() });
    setCooldown(COOLDOWN);
  }

  async function handleStart(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (password.length < 8) {
      setError("Şifre en az 8 karakter olmalıdır.");
      return;
    }
    setLoading(true);
    try {
      await sendCode();
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Doğrulama kodu gönderilemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResend() {
    setError(null);
    setLoading(true);
    try {
      await sendCode();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kod tekrar gönderilemedi.");
    } finally {
      setLoading(false);
    }
  }

  async function handleConfirm(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const v = await post("/api/inquiries/verify/confirm", {
        phone: phone.trim(),
        code: code.trim(),
      });
      await post("/api/auth/register", {
        fullName: fullName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        password,
        verificationId: v.verificationId,
      });
      router.push("/hesabim");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Kayıt tamamlanamadı.");
      setLoading(false);
    }
  }

  return (
    <div className="obp-safe-top min-h-dvh bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-3">
            <img
              src="/assets/logo-main.jpg"
              alt="OtoBeyinPazari.com"
              className="h-10 w-auto rounded-lg object-contain border border-slate-100"
            />
          </Link>
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-medium text-slate-700 hover:text-navy-900 hover:bg-slate-100 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Müşteri Vitrini</span>
          </Link>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8 sm:py-12">
        <section className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="bg-navy-900 px-6 py-5 text-white flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center">
              <ShieldCheck className="w-5 h-5 text-orange-400" />
            </div>
            <div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">Kayıt Ol</h1>
              <p className="text-xs text-white/70">Adım {step} / 2</p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {step === 1 && (
              <p className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3 text-xs leading-relaxed text-slate-600">
                Hesap zorunlu değil: üye olmadan da talep oluşturup takip kodunuzla
                sorgulayabilirsiniz.
              </p>
            )}

            {error && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
              >
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            {step === 1 ? (
              <form onSubmit={handleStart} className="space-y-5">
                <div className="space-y-1.5">
                  <label htmlFor="fullName" className={labelClass}>Ad Soyad</label>
                  <div className="relative">
                    <User className={iconClass} />
                    <input id="fullName" type="text" autoComplete="name" required minLength={2}
                      value={fullName} onChange={(e) => setFullName(e.target.value)}
                      placeholder="Adınız Soyadınız" className={inputClass} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="email" className={labelClass}>E-posta Adresi</label>
                  <div className="relative">
                    <Mail className={iconClass} />
                    <input id="email" type="email" autoComplete="email" required
                      value={email} onChange={(e) => setEmail(e.target.value)}
                      placeholder="ornek@eposta.com" className={inputClass} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="phone" className={labelClass}>Cep Telefonu</label>
                  <div className="relative">
                    <Phone className={iconClass} />
                    <input id="phone" type="tel" inputMode="tel" autoComplete="tel" required
                      value={phone} onChange={(e) => setPhone(e.target.value)}
                      placeholder="05XX XXX XX XX" className={inputClass} />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="password" className={labelClass}>Şifre</label>
                  <div className="relative">
                    <Lock className={iconClass} />
                    <input id="password" type="password" autoComplete="new-password" required minLength={8}
                      value={password} onChange={(e) => setPassword(e.target.value)}
                      placeholder="En az 8 karakter" className={inputClass} />
                  </div>
                </div>

                <button type="submit" disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm py-3 px-4 shadow-sm transition-colors cursor-pointer">
                  {loading ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Kod Gönderiliyor...</span></>) : (<span>Doğrulama Kodu Gönder</span>)}
                </button>
              </form>
            ) : (
              <form onSubmit={handleConfirm} className="space-y-5">
                <p className="text-sm text-slate-600">
                  <span className="font-semibold text-navy-900">{phone}</span> numarasına SMS ile
                  gönderilen 6 haneli kodu girin.
                </p>
                <div className="space-y-1.5">
                  <label htmlFor="code" className={labelClass}>Doğrulama Kodu</label>
                  <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code"
                    required pattern="[0-9]{6}" maxLength={6}
                    value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                    placeholder="000000"
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-center text-lg tracking-[0.4em] font-mono text-slate-900 placeholder:text-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition-colors" />
                </div>

                <button type="submit" disabled={loading || code.length !== 6}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm py-3 px-4 shadow-sm transition-colors cursor-pointer">
                  {loading ? (<><Loader2 className="w-4 h-4 animate-spin" /><span>Kaydediliyor...</span></>) : (<span>Doğrula ve Kayıt Ol</span>)}
                </button>

                <div className="flex items-center justify-between gap-3 text-sm">
                  <button type="button"
                    onClick={() => { setError(null); setCode(""); setStep(1); }}
                    className="font-semibold text-slate-600 hover:text-navy-900 cursor-pointer">
                    Bilgileri düzenle
                  </button>
                  <button type="button" onClick={handleResend} disabled={cooldown > 0 || loading}
                    className="font-semibold text-navy-900 hover:text-orange-600 disabled:text-slate-400 disabled:cursor-not-allowed cursor-pointer">
                    {cooldown > 0 ? `Tekrar gönder (${cooldown} sn)` : "Kodu tekrar gönder"}
                  </button>
                </div>
              </form>
            )}

            <p className="text-xs text-slate-500 leading-relaxed">
              Kayıt olarak kişisel verilerinizin{" "}
              <Link href="/kvkk" className="font-semibold text-navy-900 underline underline-offset-2 hover:text-orange-600">
                KVKK Aydınlatma Metni
              </Link>{" "}
              kapsamında işlenmesini kabul etmiş olursunuz.
            </p>

            <p className="text-center text-sm text-slate-600">
              Zaten hesabınız var mı?{" "}
              <Link href="/giris" className="font-semibold text-navy-900 hover:text-orange-600 underline-offset-4 hover:underline">
                Giriş yapın
              </Link>
            </p>
          </div>
        </section>
      </main>
    </div>
  );
}
