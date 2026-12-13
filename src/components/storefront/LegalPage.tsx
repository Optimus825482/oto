import type { ReactNode } from "react";
import Link from "next/link";
import { Header } from "@/components/storefront/Header";
import { Footer } from "@/components/storefront/Footer";
import type { CompanyInfo } from "@/lib/company-info";

export const LEGAL_LINKS = [
  { href: "/kvkk", label: "KVKK Aydınlatma Metni" },
  { href: "/gizlilik", label: "Gizlilik Politikası" },
  { href: "/mesafeli-satis", label: "Mesafeli Satış Sözleşmesi" },
  { href: "/iade-kosullari", label: "İade Koşulları" },
  { href: "/cerez", label: "Çerez Politikası" },
] as const;

interface LegalPageProps {
  title: string;
  intro?: string;
  company: CompanyInfo;
  currentPath: string;
  children: ReactNode;
}

/** Yasal sayfalar için ortak sunucu bileşeni düzeni. */
export function LegalPage({ title, intro, company, currentPath, children }: LegalPageProps) {
  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <nav aria-label="Yasal sayfalar" className="mb-6 flex flex-wrap gap-2">
          {LEGAL_LINKS.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              aria-current={l.href === currentPath ? "page" : undefined}
              className={`px-3 py-1.5 rounded-full text-xs font-bold border transition-colors ${
                l.href === currentPath
                  ? "bg-navy-900 text-white border-navy-900"
                  : "bg-white text-navy-900 border-slate-200 hover:border-orange-400"
              }`}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <article className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900">{title}</h1>
          {intro && <p className="mt-2 text-sm text-slate-600">{intro}</p>}
          <div className="mt-6 space-y-6 text-sm leading-relaxed text-slate-700 [&_h2]:text-base [&_h2]:font-extrabold [&_h2]:text-navy-900 [&_h2]:mb-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-1 [&_a]:text-orange-700 [&_a]:underline">
            {children}
          </div>
          <p className="mt-8 border-t border-slate-100 pt-4 text-[11px] text-slate-400">
            Bu metin taslaktır, hukuk danışmanı onaylamalıdır. Son güncelleme: 2026.
          </p>
        </article>
      </main>
      <Footer company={company} />
    </div>
  );
}

export function CompanyBlock({ company }: { company: CompanyInfo }) {
  return (
    <address className="not-italic rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-0.5">
      <p className="font-bold text-navy-900">{company.companyName}</p>
      <p>{company.companyAddress}</p>
      <p>Telefon: {company.companyPhone}</p>
      {company.companyEmail && <p>E-posta: {company.companyEmail}</p>}
    </address>
  );
}
