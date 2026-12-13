import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BadgePercent, ShieldCheck, Truck } from "lucide-react";
import { Header } from "@/components/storefront/Header";
import { Footer } from "@/components/storefront/Footer";
import { B2bApplicationForm } from "@/components/storefront/B2bApplicationForm";
import { getSystemSettings } from "@/lib/settings";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "B2B Bayi Başvurusu",
  description:
    "Oto elektrik servisleri ve ustalar için B2B bayi programı: test garantili beyin tedariği, bayi indirimi.",
};

export const dynamic = "force-dynamic";

export default async function BayiBasvuruPage() {
  const [settings, company] = await Promise.all([getSystemSettings(), getCompanyInfo()]);
  if (!settings.enableB2bDealers) notFound();

  const discount = Number.isFinite(settings.b2bDiscountPercent)
    ? Math.max(0, settings.b2bDiscountPercent)
    : 0;
  const discountLabel = `%${discount.toLocaleString("tr-TR", { maximumFractionDigits: 1 })}`;

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        <section className="max-w-2xl mx-auto text-center space-y-2">
          <h1 className="text-2xl sm:text-3xl font-extrabold text-navy-900">B2B Bayi Başvurusu</h1>
          <p className="text-sm text-slate-600">
            Oto elektrik servisi veya beyin tamir atölyesi misiniz? Bayi programımıza katılın,
            test garantili parçaları bayi fiyatıyla alın.
          </p>
        </section>

        <ul className="max-w-2xl mx-auto mt-6 grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <li className="rounded-2xl bg-white border border-orange-200 p-4 text-center">
            <BadgePercent className="w-5 h-5 mx-auto text-orange-600" />
            <p className="mt-2 text-xl font-extrabold text-orange-700">{discountLabel}</p>
            <p className="text-xs text-slate-600">onaylı bayilere özel indirim</p>
          </li>
          <li className="rounded-2xl bg-white border border-slate-200 p-4 text-center">
            <ShieldCheck className="w-5 h-5 mx-auto text-emerald-600" />
            <p className="mt-2 font-bold text-navy-900">Test garantili</p>
            <p className="text-xs text-slate-600">her parça tezgâhta test edilir</p>
          </li>
          <li className="rounded-2xl bg-white border border-slate-200 p-4 text-center">
            <Truck className="w-5 h-5 mx-auto text-navy-700" />
            <p className="mt-2 font-bold text-navy-900">Hızlı sevk</p>
            <p className="text-xs text-slate-600">merkezden tek noktadan tedarik</p>
          </li>
        </ul>
        <p className="max-w-2xl mx-auto mt-3 text-center text-[11px] text-slate-500">
          İndirim, başvurunuz onaylandıktan sonra bayi hesabınıza tanımlanır.
        </p>

        <div className="max-w-2xl mx-auto mt-6">
          <B2bApplicationForm />
        </div>
      </main>
      <Footer company={company} />
    </div>
  );
}
