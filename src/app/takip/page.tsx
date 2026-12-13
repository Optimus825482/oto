"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  PackageSearch,
  ArrowRight,
  ShieldCheck,
  AlertCircle,
} from "lucide-react";
import { Header } from "@/components/storefront/Header";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";



export default function TrackingLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [searchingCode, setSearchingCode] = useState<string | null>(null);

  function goToTracking(target: string) {
    setError(null);
    setSearchingCode(target);
    router.push(`/takip/${encodeURIComponent(target)}`);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (!trimmed) {
      setError("Lütfen talep veya sipariş takip kodunuzu giriniz (ör. OBP-202603).");
      return;
    }
    goToTracking(trimmed);
  }

  if (searchingCode) {
    return (
      <BrandLoadingScreen
        title={`Takip Kodu: ${searchingCode}`}
        subtitle="8 adımlı sipariş ve test laboratuvarı durumu sorgulanıyor..."
        badge="CANLI SİPARİŞ TAKİBİ"
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />

      <main className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-10 sm:py-16">
        <div className="bg-white rounded-3xl border border-slate-200 shadow-lg overflow-hidden">
          <div className="bg-navy-900 px-6 sm:px-8 py-6 text-white flex items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
              <PackageSearch className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-extrabold">
                Sipariş Takip
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-0.5">
                SMS ile gelen takip kodunuzu yazın.
              </p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="p-6 sm:p-8 space-y-5">
            {error && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="tracking-code-input"
                className="block text-xs font-bold text-navy-900 uppercase tracking-wide mb-2"
              >
                Talep / Sipariş Kodu
              </label>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  id="tracking-code-input"
                  type="text"
                  value={code}
                  onChange={(e) => {
                    setCode(e.target.value.toUpperCase());
                    if (error) setError(null);
                  }}
                  placeholder="Örn: OBP-202603"
                  className="flex-1 px-4 py-3.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none font-mono text-base font-bold uppercase text-navy-900 placeholder:font-sans placeholder:font-normal placeholder:normal-case placeholder:text-slate-400"
                />
                <button
                  type="submit"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-bold text-sm shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer shrink-0"
                >
                  <span>Sorgula</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-slate-500">
              Sorgulamak için hesap gerekmez, takip kodunuz yeterli. Tüm taleplerinizi tek yerde
              görmek isterseniz{" "}
              <Link
                href="/giris"
                className="font-semibold text-navy-900 hover:text-orange-600 underline underline-offset-4"
              >
                hesabınıza giriş yapın
              </Link>
              .
            </p>

            <div className="flex items-center justify-between gap-3 pt-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-emerald-600" />
                Tüm süreç OtoBeyinPazari güvencesi altındadır.
              </span>
              <Link
                href="/"
                className="font-semibold text-navy-900 hover:text-orange-600 underline underline-offset-4"
              >
                Yeni Parça Sorgula
              </Link>
            </div>
          </form>
        </div>
      </main>
    </div>
  );
}
