"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Header } from "@/components/storefront/Header";
import { QuickInquiryForm } from "@/components/storefront/QuickInquiryForm";
import { HowItWorksSection } from "@/components/storefront/HowItWorksSection";
import { Footer } from "@/components/storefront/Footer";

function StorefrontContent() {
  const category = useSearchParams().get("category")?.toUpperCase() || "ALL";

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 w-full max-w-2xl mx-auto px-4 sm:px-6 py-8 sm:py-14 space-y-12">
        <section className="space-y-6">
          <div className="text-center space-y-2">
            <h1 className="text-2xl sm:text-4xl font-extrabold text-navy-900 tracking-tight text-balance">
              Aracınızın beynini bulalım
            </h1>
            <p className="text-sm sm:text-base text-slate-600 text-balance">
              Parça numarasını ve telefonunuzu yazın; test edilmiş parçanın fiyatını SMS ile gönderelim.
            </p>
          </div>
          <QuickInquiryForm prefillCategory={category} prefillNonce={category === "ALL" ? 0 : 1} />
        </section>
        <HowItWorksSection />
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
