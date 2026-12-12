"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import {
  ExternalLink,
  Inbox,
  Loader2,
  Lock,
  LogOut,
  Menu,
  PackageCheck,
  UserCircle2,
  Wallet,
} from "lucide-react";

interface SessionUser {
  userId: string;
  email: string;
  fullName: string;
  role: string;
  supplierId?: string | null;
}

const NAV_ITEMS = [
  {
    href: "/tedarikci",
    label: "Talepler",
    icon: Inbox,
  },
  {
    href: "/tedarikci/teklifler",
    label: "Tekliflerim",
    icon: PackageCheck,
  },
  {
    href: "/tedarikci/cari",
    label: "Hesabım",
    icon: Wallet,
  },
];

export default function SupplierShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;

    async function verifySession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        if (!data?.user || data.user.role !== "SUPPLIER") {
          router.replace("/giris");
          return;
        }

        setUser(data.user);
        setCheckingAuth(false);
      } catch {
        if (!active) return;
        router.replace("/giris");
      }
    }

    verifySession();
    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/giris");
      router.refresh();
    }
  }

  if (checkingAuth) {
    return (
      <BrandLoadingScreen
        title="Tedarikçi Portalı (Kapalı Ağ)"
        subtitle="Tedarikçi oturumu doğrulanıyor..."
        badge="ONAYLI TEDARİKÇİ AĞI"
      />
    );
  }

  return (
    <div className="min-h-dvh bg-slate-50 flex flex-col lg:flex-row">
      {/* Masaüstü Sol Sidebar */}
      <aside className="no-print hidden lg:flex lg:flex-col lg:w-72 lg:fixed lg:inset-y-0 bg-navy-900 text-white border-r border-navy-800">
        <div className="p-5 border-b border-white/10 space-y-4">
          <Link href="/tedarikci" className="flex items-center gap-3">
            <img
              src="/assets/logo-main.jpg"
              alt="OtoBeyinPazari.com"
              className="h-10 w-auto rounded-lg object-contain bg-white p-0.5"
            />
            <div>
              <span className="block text-sm font-bold text-white leading-tight">
                OtoBeyinPazari
              </span>
              <span className="block text-[11px] text-slate-300">
                Tedarikçi Portalı
              </span>
            </div>
          </Link>

        </div>

        <nav className="flex-1 p-4 space-y-1.5">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-orange-500 text-white shadow-sm"
                    : "text-slate-200 hover:bg-white/10 hover:text-white"
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-white/10 space-y-3">
          <PwaInstallButton
            label="Tedarikçi Uygulamasını Kur"
            appTitle="OtoBeyin Tedarikçi Portalı"
            variant="dark"
          />
          <div className="flex items-center gap-2.5 rounded-xl bg-white/5 px-3 py-2.5">
            <UserCircle2 className="w-8 h-8 text-orange-400 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-white truncate">
                {user?.fullName || "Onaylı Tedarikçi"}
              </p>
              <p className="text-xs text-slate-300 truncate">{user?.email}</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-medium text-slate-200 transition-colors"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Vitrin</span>
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 hover:bg-rose-500/25 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>{loggingOut ? "Çıkılıyor" : "Çıkış Yap"}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobil Üst Gezinme Çubuğu */}
      <header className="no-print obp-safe-top lg:hidden sticky top-0 z-30 bg-navy-900 text-white border-b border-navy-800">
        <div className="px-4 h-16 flex items-center justify-between gap-3">
          <Link href="/tedarikci" className="flex items-center gap-2.5 min-w-0">
            <img
              src="/assets/logo-main.jpg"
              alt="OtoBeyinPazari.com"
              className="h-9 w-auto rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            <div className="min-w-0">
              <span className="block text-sm font-bold truncate">
                Tedarikçi Portalı
              </span>
            </div>
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(true)}
            aria-label="Hesap menüsünü aç"
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-white/10 text-white transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
          >
            <Menu className="h-5 w-5" />
          </button>
        </div>

        {/* Mobil Hızlı Sekme Şeridi */}
        <div className="px-4 pb-2.5 flex items-center gap-1.5 overflow-x-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-orange-500 text-white"
                    : "bg-white/10 text-slate-200 hover:bg-white/15"
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </div>
      </header>

      <Sheet
        open={mobileMenuOpen}
        onOpenChange={setMobileMenuOpen}
        side="bottom"
        title="Hesabım"
        description={
          user ? `${user.fullName || "Onaylı Tedarikçi"} · ${user.email}` : undefined
        }
      >
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-3">
            <UserCircle2 className="w-9 h-9 text-orange-500 shrink-0" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-navy-900 truncate">
                {user?.fullName || "Onaylı Tedarikçi"}
              </p>
              <p className="text-xs text-slate-500 truncate">{user?.email}</p>
            </div>
          </div>

          <PwaInstallButton
            label="Tedarikçi Uygulamasını Kur"
            appTitle="OtoBeyin Tedarikçi Portalı"
            variant="dark"
          />

          <SheetClose asChild>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <ExternalLink className="w-4 h-4" />
              <span>Vitrin</span>
            </Link>
          </SheetClose>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              handleLogout();
            }}
            disabled={loggingOut}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-60"
          >
            <LogOut className="w-4 h-4" />
            <span>{loggingOut ? "Çıkılıyor..." : "Çıkış Yap"}</span>
          </button>
        </div>
      </Sheet>

      {/* Ana İçerik Alanı */}
      <main className="flex-1 lg:pl-72 min-w-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
