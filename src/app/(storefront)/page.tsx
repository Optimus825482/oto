"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Check } from "lucide-react";
import { PlatformSections } from "@/components/storefront/PlatformSections";
import { Header } from "@/components/storefront/Header";
import { QuickInquiryForm } from "@/components/storefront/QuickInquiryForm";
import { HowItWorksSection } from "@/components/storefront/HowItWorksSection";
import { Footer } from "@/components/storefront/Footer";

function StorefrontContent() {
  const category = useSearchParams().get("category")?.toUpperCase() || "ALL";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1">
        <section id="talep" className="bg-navy-950 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-14">
            <div className="space-y-5">
              <p className="text-xs font-bold tracking-widest text-orange-400">OTO ELEKTRONİK TEDARİK PLATFORMU</p>
              <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
                Aracınızın beynini bulalım
              </h1>
              <p className="max-w-lg text-base text-slate-300">
                Parça numarasını ve telefonunuzu yazın. Tedarikçi ağımızdan bulalım, test edelim, fiyatını SMS ile gönderelim.
              </p>
              <ul className="hidden gap-2 text-sm font-semibold text-slate-200 lg:grid">
                {["Test edilmiş parça", "E-fatura ve test sertifikası", "14 gün iade güvencesi"].map((item) => (
                  <li key={item} className="flex items-center gap-2">
                    <Check className="w-4 h-4 text-orange-400" aria-hidden="true" />
                    {item}
                  </li>
                ))}
              </ul>
            </div>
            <div className="min-w-0 text-slate-900">
              <QuickInquiryForm prefillCategory={category} prefillNonce={category === "ALL" ? 0 : 1} />
            </div>
          </div>
        </section>
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20">
          <HowItWorksSection />
        </div>
        <PlatformSections />
      </main>
      <Footer />
    </div>
  );
}

export default function StorefrontPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 flex items-center justify-center text-sm font-semibold text-navy-900">
          OtoBeyinPazari.com yükleniyor...
        </div>
      }
    >
      <StorefrontContent />
    </Suspense>
  );
}
