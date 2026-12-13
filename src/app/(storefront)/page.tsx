import React from "react";
import { Check } from "lucide-react";
import { PlatformSections } from "@/components/storefront/PlatformSections";
import { Header } from "@/components/storefront/Header";
import { QuickInquiryForm } from "@/components/storefront/QuickInquiryForm";
import { HowItWorksSection } from "@/components/storefront/HowItWorksSection";
import { ProductShowcase } from "@/components/storefront/ProductShowcase";
import { InquirySheet } from "@/components/storefront/InquirySheet";
import { Footer } from "@/components/storefront/Footer";
import { ServiceAnnouncements } from "@/components/storefront/ServiceAnnouncements";
import { PART_CATEGORIES } from "@/types/domain";
import { getPublicSettingsBundle } from "@/lib/settings";
import { getSiteContent } from "@/lib/site-content";

const VALID_CATEGORY_CODES = new Set<string>(PART_CATEGORIES.map((c) => c.code));

/**
 * Ana sayfa sunucu bileşeni: hero metni, "Nasıl çalışır", platform bölümleri
 * ve footer ilk HTML'de gelir (FCP için JS beklenmez). Form, katalog ve
 * kategori çipleri istemci adalarıdır; aralarındaki seçim `obp:*` olaylarıyla
 * taşınır (aynı sayfada state paylaşımı için).
 */
export default async function StorefrontPage({
  searchParams,
}: {
  searchParams: Promise<{ category?: string }>;
}) {
  const params = await searchParams;
  const categoryParam = params?.category?.toUpperCase() || "ALL";
  const initialCategory = VALID_CATEGORY_CODES.has(categoryParam)
    ? categoryParam
    : "ALL";

  // Tek DB okuması: firma bilgisi + sistem ayarları aynı satırdan;
  // düzenlenebilir sayfa metinleri paralel çekilir.
  const [{ company, settings }, content] = await Promise.all([
    getPublicSettingsBundle(),
    getSiteContent(),
  ]);
  const heroBadges = content["hero.badges"]
    .split(",")
    .map((badge) => badge.trim())
    .filter(Boolean);

  // Google'a Organization ve WebSite (SearchAction) yapısal verisi sunulur.
  // `<` karakteri JSON-LD içinde kaçırılır; script içeriği React'te ham basılır.
  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        name: company.companyName,
        url: baseUrl,
        logo: `${baseUrl}/assets/logo-main.jpg`,
        ...(company.companyPhone ? { telephone: company.companyPhone } : {}),
        ...(company.companyEmail ? { email: company.companyEmail } : {}),
      },
      {
        "@type": "WebSite",
        name: company.companyName,
        url: baseUrl,
        potentialAction: {
          "@type": "SearchAction",
          target: `${baseUrl}/?q={search_term_string}`,
          "query-input": "required name=search_term_string",
        },
      },
    ],
  }).replace(/</g, "\\u003c");

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <script type="application/ld+json">{jsonLd}</script>
      <Header />
      <main className="flex-1">
        <section id="talep" className="scroll-mt-20 bg-navy-950 text-white">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-16 grid items-center gap-8 lg:grid-cols-[1fr_minmax(0,30rem)] lg:gap-14">
            <div className="space-y-5">
              <p className="text-xs font-bold tracking-widest text-orange-400">
                OTO ELEKTRONİK TEDARİK PLATFORMU
              </p>
              <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight text-balance">
                {content["hero.title"]}
              </h1>
              <p className="max-w-lg text-base text-slate-300">
                {content["hero.subtitle"]}
              </p>
              {heroBadges.length > 0 && (
                <ul className="hidden gap-2 text-sm font-semibold text-slate-200 lg:grid">
                  {heroBadges.map((item) => (
                    <li key={item} className="flex items-center gap-2">
                      <Check className="w-4 h-4 text-orange-400" aria-hidden="true" />
                      {item}
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="min-w-0 text-slate-900">
              <QuickInquiryForm
                prefillCategory={initialCategory}
                prefillNonce={initialCategory === "ALL" ? 0 : 1}
              />
            </div>
          </div>
        </section>
        <ServiceAnnouncements settings={settings} />
        <div className="max-w-6xl mx-auto px-4 sm:px-6 pt-14 sm:pt-20">
          <HowItWorksSection />
        </div>
        <PlatformSections
          catalogSlot={
            <ProductShowcase
              initialCategory={initialCategory}
              title={content["catalog.title"]}
              subtitle={content["catalog.subtitle"]}
            />
          }
        />
        <InquirySheet />
      </main>
      <Footer company={company} />
    </div>
  );
}
