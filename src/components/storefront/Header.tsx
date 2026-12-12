"use client";

import { useState } from "react";
import Link from "next/link";
import {
  Boxes,
  Building2,
  HelpCircle,
  LogIn,
  Menu,
  PackageSearch,
  Store,
  type LucideIcon,
} from "lucide-react";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { MobileTabBar } from "@/components/storefront/MobileTabBar";

const LINK =
  "rounded-lg px-3 py-2 text-sm font-semibold text-navy-900 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

const MENU_ITEM =
  "flex min-h-[48px] select-none touch-manipulation items-center gap-3 rounded-xl px-3 text-sm font-semibold text-navy-900 transition-colors hover:bg-slate-50 active:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

const MENU_LINKS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/#nasil-calisir", label: "Nasıl Çalışır", icon: HelpCircle },
  { href: "/#katalog", label: "Ürün Kataloğu", icon: Boxes },
  { href: "/takip", label: "Sipariş Takip", icon: PackageSearch },
  { href: "/tedarikci-basvuru", label: "Tedarikçi Ol", icon: Store },
  { href: "/giris", label: "Tedarikçi Girişi", icon: LogIn },
  { href: "/b2b-bayi", label: "Özel Servis Başvurusu", icon: Building2 },
];

export function Header() {
  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <>
      <header className="obp-safe-top w-full border-b border-slate-200 bg-white md:sticky top-0 z-40 no-print">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="shrink-0 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <img
              src="/assets/logo-main.jpg"
              alt="OtoBeyinPazari.com"
              className="h-8 lg:h-11 w-auto object-contain"
            />
          </Link>

          <nav aria-label="Ana menü" className="hidden lg:flex items-center gap-1">
            <Link href="/#nasil-calisir" className={LINK}>Nasıl Çalışır</Link>
            <Link href="/takip" className={LINK}>Sipariş Takip</Link>
            <Link href="/tedarikci-basvuru" className={LINK}>Tedarikçi Ol</Link>
          </nav>

          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Menüyü aç"
            aria-haspopup="dialog"
            aria-expanded={menuOpen}
            className="lg:hidden inline-flex h-11 w-11 shrink-0 touch-manipulation items-center justify-center rounded-xl border border-slate-200 text-navy-900 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        <Sheet
          open={menuOpen}
          onOpenChange={setMenuOpen}
          side="bottom"
          title="Menü"
          description="OtoBeyinPazari.com"
        >
          <div className="flex flex-col gap-1">
            {MENU_LINKS.map(({ href, label, icon: Icon }) => (
              <SheetClose asChild key={href}>
                <Link href={href} className={MENU_ITEM}>
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-orange-50 text-orange-600">
                    <Icon className="h-[18px] w-[18px]" aria-hidden="true" />
                  </span>
                  {label}
                </Link>
              </SheetClose>
            ))}

            <div className="mt-2 border-t border-slate-100 pt-3">
              <PwaInstallButton variant="light" label="Uygulamayı Kur" />
            </div>
          </div>
        </Sheet>
      </header>

      <MobileTabBar onOpenMenu={() => setMenuOpen(true)} />
    </>
  );
}
