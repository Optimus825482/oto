import type { Metadata } from "next";
import Link from "next/link";
import { Handshake, Home, PackageSearch, Search } from "lucide-react";

export const metadata: Metadata = {
  title: "Sayfa Bulunamadı",
};

export default function NotFound() {
  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 px-4 py-12 text-center">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 shadow-sm">
        <img
          src="/assets/logo-main.jpg"
          alt="OtoBeyinPazari.com"
          className="mx-auto mb-6 h-12 w-auto object-contain"
        />
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
          <Search className="h-7 w-7" />
        </div>
        <h1 className="text-xl font-extrabold text-navy-900">
          Sayfa bulunamadı
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Aradığınız sayfa taşınmış veya hiç var olmamış olabilir.
        </p>

        <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:justify-center">
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Home className="h-4 w-4" />
            Ana Sayfa
          </Link>
          <Link
            href="/takip"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <PackageSearch className="h-4 w-4" />
            Sipariş Takip
          </Link>
          <Link
            href="/#katalog"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Search className="h-4 w-4" />
            Ürün Kataloğu
          </Link>
          <Link
            href="/tedarikci-basvuru"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-navy-900 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Handshake className="h-4 w-4" />
            Tedarikçi Ol
          </Link>
        </div>
      </div>
    </main>
  );
}
