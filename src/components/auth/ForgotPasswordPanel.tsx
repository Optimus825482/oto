"use client";

import { useState, type FormEvent } from "react";
import { AlertCircle, ArrowLeft, CheckCircle2, KeyRound, Loader2, Send } from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500 transition-colors";

interface Props {
  initialEmail?: string;
  onBack: () => void;
}

/**
 * "Şifremi unuttum" akışı: 1) e-posta → SMS ile 6 haneli kod, 2) kod + yeni şifre.
 * Sunucu yanıtları hesabın var olup olmadığını ele vermez.
 */
export function ForgotPasswordPanel({ initialEmail = "", onBack }: Props) {
  const [step, setStep] = useState<"request" | "verify" | "done">("request");
  const [email, setEmail] = useState(initialEmail);
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [newPassword2, setNewPassword2] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  async function post(url: string, body: unknown) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data?.error || "İşlem tamamlanamadı.");
    return data as { message?: string };
  }

  async function handleRequest(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const data = await post("/api/auth/forgot-password", { email: email.trim() });
      setInfo(data.message ?? null);
      setStep("verify");
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (newPassword.length < 8) {
      setError("Yeni şifre en az 8 karakter olmalıdır.");
      return;
    }
    if (newPassword !== newPassword2) {
      setError("Yeni şifreler birbiriyle eşleşmiyor.");
      return;
    }
    setLoading(true);
    try {
      const data = await post("/api/auth/reset-password", {
        email: email.trim(),
        code: code.trim(),
        newPassword,
      });
      setInfo(data.message ?? "Şifreniz güncellendi.");
      setStep("done");
    } catch (err) {
      setError(err instanceof Error ? err.message : "İşlem tamamlanamadı.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="p-6 space-y-5">
      <div>
        <h2 className="text-base font-bold text-navy-900">Şifremi Unuttum</h2>
        <p className="mt-1 text-xs text-slate-600">
          Hesabınızda kayıtlı cep telefonunuza 6 haneli doğrulama kodu gönderilir.
        </p>
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
          <span>{error}</span>
        </div>
      )}
      {info && step !== "request" && (
        <div role="status" className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0 text-emerald-600" />
          <span>{info}</span>
        </div>
      )}

      {step === "request" && (
        <form onSubmit={handleRequest} className="space-y-4">
          <label className="block text-sm font-semibold text-navy-900">
            E-posta adresi
            <input
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={`${inputClass} mt-1.5`}
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            Kod Gönder
          </button>
        </form>
      )}

      {step === "verify" && (
        <form onSubmit={handleVerify} className="space-y-4">
          <label className="block text-sm font-semibold text-navy-900">
            SMS kodu
            <input
              required
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="\d{6}"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              className={`${inputClass} mt-1.5 font-mono tracking-[0.4em]`}
            />
          </label>
          <label className="block text-sm font-semibold text-navy-900">
            Yeni şifre (en az 8 karakter)
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={`${inputClass} mt-1.5`}
            />
          </label>
          <label className="block text-sm font-semibold text-navy-900">
            Yeni şifre (tekrar)
            <input
              type="password"
              required
              minLength={8}
              autoComplete="new-password"
              value={newPassword2}
              onChange={(e) => setNewPassword2(e.target.value)}
              className={`${inputClass} mt-1.5`}
            />
          </label>
          <button
            type="submit"
            disabled={loading}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-semibold text-sm py-3 px-4 cursor-pointer"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            Şifreyi Sıfırla
          </button>
          <button
            type="button"
            onClick={() => {
              setStep("request");
              setInfo(null);
              setError(null);
            }}
            className="w-full text-xs font-semibold text-slate-600 hover:text-navy-900 cursor-pointer"
          >
            Kod gelmedi mi? Yeniden gönder
          </button>
        </form>
      )}

      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-navy-900 hover:text-orange-600 cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Giriş ekranına dön
      </button>
    </div>
  );
}
