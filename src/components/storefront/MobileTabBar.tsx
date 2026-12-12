"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Boxes, ClipboardPlus, Menu, PackageSearch } from "lucide-react";

interface MobileTabBarProps {
  onOpenMenu: () => void;
}

const ITEM =
  "flex min-h-[56px] select-none touch-manipulation flex-col items-center justify-center gap-0.5 rounded-lg transition-transform active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

function itemClass(active: boolean) {
  return `${ITEM} ${active ? "text-orange-600" : "text-slate-500"}`;
}

export function MobileTabBar({ onOpenMenu }: MobileTabBarProps) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isTracking = pathname === "/takip" || pathname.startsWith("/takip/");

  return (
    <nav
      aria-label="Mobil ana menü"
      className="obp-tabbar no-print grid grid-cols-4 gap-1 px-1 lg:hidden"
    >
      <Link
        href="/#talep"
        aria-current={isHome ? "page" : undefined}
        className={itemClass(isHome)}
      >
        <ClipboardPlus className="h-5 w-5" aria-hidden="true" />
        <span className="text-[11px] font-semibold">Talep</span>
      </Link>

      <Link href="/#katalog" className={itemClass(false)}>
        <Boxes className="h-5 w-5" aria-hidden="true" />
        <span className="text-[11px] font-semibold">Katalog</span>
      </Link>

      <Link
        href="/takip"
        aria-current={isTracking ? "page" : undefined}
        className={itemClass(isTracking)}
      >
        <PackageSearch className="h-5 w-5" aria-hidden="true" />
        <span className="text-[11px] font-semibold">Takip</span>
      </Link>

      <button
        type="button"
        onClick={onOpenMenu}
        aria-label="Menüyü aç"
        aria-haspopup="dialog"
        className={itemClass(false)}
      >
        <Menu className="h-5 w-5" aria-hidden="true" />
        <span className="text-[11px] font-semibold">Menü</span>
      </button>
    </nav>
  );
}
