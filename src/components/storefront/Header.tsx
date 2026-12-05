import React from "react";
import Link from "next/link";

const LINK =
  "rounded-lg px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

export function Header() {
  return (
    <header className="w-full border-b border-slate-200 bg-white md:sticky top-0 z-40 no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link href="/" className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500">
          <img src="/assets/logo-main.jpg" alt="OtoBeyinPazari.com" className="h-9 sm:h-11 w-auto object-contain" />
        </Link>
        <nav aria-label="Ana menü" className="flex items-center gap-1">
          <Link href="/#nasil-calisir" className={`${LINK} hidden sm:block`}>Nasıl Çalışır</Link>
          <Link href="/takip" className={LINK}>Sipariş Takip</Link>
          <Link href="/tedarikci-basvuru" className={LINK}>Tedarikçi Ol</Link>
        </nav>
      </div>
    </header>
  );
}
