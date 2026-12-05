"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import {
  DEFAULT_PUBLIC_SETTINGS,
  fetchPublicSettings,
  type PublicSystemSettings,
} from "@/components/storefront/HowItWorksSection";
import { useCompanyInfo } from "@/lib/useCompanyInfo";

export function Footer() {
  const company = useCompanyInfo();
  const [settings, setSettings] = useState<PublicSystemSettings>(
    DEFAULT_PUBLIC_SETTINGS
  );

  useEffect(() => {
    let active = true;
    fetchPublicSettings().then((loaded) => {
      if (active) setSettings(loaded);
    });
    return () => {
      active = false;
    };
  }, []);

  return (
    <footer className="bg-navy-950 text-slate-300 mt-12 text-sm no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row sm:justify-between gap-8">
        <address className="not-italic space-y-1.5">
          <p className="font-bold text-white">{company.companyName}</p>
          <p>{company.companyAddress}</p>
          <p>
            <a href={`tel:${company.companyPhone.replace(/[^\d+]/g, "")}`} className="font-semibold text-white hover:text-orange-400">
              {company.companyPhone}
            </a>
          </p>
          <p>{company.workingHours}</p>
          {company.companyEmail && (
            <a href={`mailto:${company.companyEmail}`} className="block break-all hover:text-orange-400">
              {company.companyEmail}
            </a>
          )}
        </address>
        <nav aria-label="Alt menü" className="flex flex-col items-start gap-2.5">
          <Link href="/takip" className="hover:text-orange-400">Sipariş Takip</Link>
          <Link href="/tedarikci-basvuru" className="hover:text-orange-400">Tedarikçi Ol</Link>
          <Link href="/giris" className="hover:text-orange-400">Tedarikçi Girişi</Link>
          {settings.enableB2bDealers && (
            <Link href="/b2b-bayi" className="hover:text-orange-400">Özel Servis Başvurusu</Link>
          )}
          <PwaInstallButton label="Uygulamayı Kur" appTitle="OtoBeyinPazari.com" variant="compact" />
        </nav>
      </div>
      <div className="border-t border-navy-800 px-4 py-4 text-center text-xs text-slate-400 space-y-1">
        <p>Test Garantili Merkezi Tedarik • Güvenli 3D Ödeme • Kurumsal E-Fatura • 14 Gün Koşulsuz İade</p>
        <p>© 2026 {company.companyName}</p>
      </div>
    </footer>
  );
}
