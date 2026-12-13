"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import { AdminCommandPalette } from "@/components/admin/AdminCommandPalette";
import { AdminPreferences } from "@/components/admin/AdminPreferences";
import { Toaster } from "sonner";
import { motion, useReducedMotion } from "motion/react";
import {
  BarChart3,
  Building2,
  Calculator,
  ChevronDown,
  ClipboardList,
  Contact,
  Database,
  ExternalLink,
  FileText,
  Flame,
  FlaskConical,
  Inbox,
  LayoutDashboard,
  LayoutTemplate,
  LogOut,
  Menu,
  PackageCheck,
  Plug,
  ReceiptText,
  Search,
  Sparkles,
  RotateCcw,
  ScrollText,
  Trash2,
  Store,
  UserCog,
  Users,
} from "lucide-react";

export interface AdminUser {
  userId: string;
  email: string;
  fullName: string;
  role: "ADMIN" | "OPERATOR" | "TECHNICIAN" | "SUPPLIER" | "CUSTOMER";
}

const ALLOWED_ROLES = new Set(["ADMIN", "OPERATOR", "TECHNICIAN"]);

const ROLE_LABELS: Record<string, string> = {
  ADMIN: "Sistem Yöneticisi",
  OPERATOR: "Operasyon Uzmanı",
  TECHNICIAN: "Test Teknisyeni",
};

const NAV_GROUPS: {
  label: string;
  items: {
    href: string;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    exact?: boolean;
  }[];
}[] = [
  {
    label: "GENEL",
    items: [
      {
        href: "/admin",
        label: "Kontrol Paneli",
        icon: LayoutDashboard,
        exact: true,
      },
    ],
  },
  {
    label: "SİSTEM",
    items: [
      { href: "/admin/firma", label: "Firma Bilgileri", icon: Contact },
      { href: "/admin/ayarlar", label: "Entegrasyonlar", icon: Plug },
      { href: "/admin/ek-hizmetler", label: "Ek Hizmetler", icon: Sparkles },
      { href: "/admin/kullanicilar", label: "Kullanıcılar", icon: UserCog },
      { href: "/admin/denetim-kaydi", label: "Denetim Kaydı", icon: ScrollText },
      { href: "/admin/test-temizleme", label: "Test Verisi Temizleme", icon: Trash2 },
    ],
  },
  {
    label: "İÇERİK YÖNETİMİ",
    items: [
      { href: "/admin/urunler", label: "Ürün & Stok", icon: Store },
      { href: "/admin/arsiv", label: "Parça Arşivi", icon: Database },
      {
        href: "/admin/icerik/sayfalar",
        label: "Sayfa İçerikleri",
        icon: LayoutTemplate,
      },
    ],
  },
  {
    label: "TALEP & TEDARİK",
    items: [
      { href: "/admin/talepler", label: "Talepler", icon: Inbox },
      { href: "/admin/siparisler", label: "Siparişler", icon: PackageCheck },
      { href: "/admin/iadeler", label: "İadeler", icon: RotateCcw },
      { href: "/admin/musteriler", label: "Müşteriler", icon: Users },
      { href: "/admin/test-lab", label: "Test Lab", icon: FlaskConical },
      { href: "/admin/tedarikciler", label: "Tedarikçiler", icon: Building2 },
    ],
  },
  {
    label: "ÖN MUHASEBE",
    items: [
      {
        href: "/admin/muhasebe",
        label: "Muhasebe Özeti",
        icon: Calculator,
        exact: true,
      },
      {
        href: "/admin/muhasebe/basvurular",
        label: "Başvurular",
        icon: ClipboardList,
      },
      {
        href: "/admin/muhasebe/tedarikciler",
        label: "Tedarikçi Yönetimi",
        icon: Building2,
      },
      {
        href: "/admin/muhasebe/giderler",
        label: "Giderler",
        icon: ReceiptText,
      },
      {
        href: "/admin/muhasebe/e-fatura",
        label: "E-Fatura",
        icon: FileText,
      },
    ],
  },
  {
    label: "ANALYTICS & SEO",
    items: [
      {
        href: "/admin/analytics",
        label: "Genel Bakış",
        icon: BarChart3,
        exact: true,
      },
      {
        href: "/admin/analytics/isi-haritasi",
        label: "Isı Haritası",
        icon: Flame,
      },
      {
        href: "/admin/analytics/rakipler",
        label: "Rakip Takip",
        icon: Building2,
      },
      {
        href: "/admin/analytics/seo-denetimi",
        label: "SEO Denetimi",
        icon: Search,
      },
    ],
  },
];

const TECHNICIAN_ALLOWED_HREFS = new Set([
  "/admin/siparisler",
  "/admin/test-lab",
  "/admin/arsiv",
]);

function filterGroupsForRole(role?: string) {
  if (role !== "TECHNICIAN") return NAV_GROUPS;
  return NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter((item) => TECHNICIAN_ALLOWED_HREFS.has(item.href)),
  })).filter((g) => g.items.length > 0);
}

const NAV_LINK =
  "inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold text-slate-300 transition-colors hover:bg-white/10 hover:text-white";

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [loggingOut, setLoggingOut] = useState(false);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [menuLeft, setMenuLeft] = useState(0);
  const reducedMotion = useReducedMotion();
  const navRef = useRef<HTMLElement | null>(null);
  const closeTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    let active = true;
    async function verifySession() {
      try {
        const res = await fetch("/api/auth/me", { cache: "no-store" });
        if (!res.ok) {
          router.replace("/giris");
          return;
        }
        const data = await res.json();
        const me = data?.user as AdminUser | null | undefined;
        if (!me || !ALLOWED_ROLES.has(me.role)) {
          router.replace("/giris");
          return;
        }
        if (active) {
          setUser(me);
          setCheckingAuth(false);
        }
      } catch {
        router.replace("/giris");
      }
    }
    verifySession();
    return () => {
      active = false;
      window.clearTimeout(closeTimer.current);
    };
  }, [router]);

  // Rota değişince menü kapanır.
  useEffect(() => {
    setOpenGroup(null);
    setMobileNavOpen(false);
  }, [pathname]);

  // Dışarı tıklama / Escape ile menüyü kapat.
  useEffect(() => {
    if (!openGroup) return;
    function onPointerDown(event: MouseEvent) {
      if (navRef.current && !navRef.current.contains(event.target as Node)) {
        setOpenGroup(null);
      }
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") setOpenGroup(null);
    }
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [openGroup]);

  async function handleLogout() {
    setLoggingOut(true);
    setMobileNavOpen(false);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/giris");
    }
  }

  function isActiveLink(href: string, exact = false) {
    if (exact) return pathname === href;
    return pathname === href || pathname.startsWith(`${href}/`);
  }

  function isGroupActive(items: { href: string; exact?: boolean }[]) {
    return items.some((item) => isActiveLink(item.href, item.exact));
  }

  function scheduleClose() {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpenGroup(null), 160);
  }

  function cancelClose() {
    window.clearTimeout(closeTimer.current);
  }

  if (checkingAuth) {
    return (
      <BrandLoadingScreen
        title="OtoBeyinPazari"
        subtitle="Yönetim paneli hazırlanıyor..."
        badge="YÖNETİM PANELİ"
      />
    );
  }

  return (
    <div className="admin-shell min-h-dvh bg-slate-50 flex flex-col">
      <header className="obp-safe-top sticky top-0 z-40 border-b border-white/10 bg-gradient-to-b from-navy-950 to-navy-900 text-white shadow-lg shadow-navy-950/20">
        {/* Üst satır: marka + kullanıcı */}
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-3 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Admin menüsünü aç"
            aria-expanded={mobileNavOpen}
            className="-ml-2 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <Link
            href="/admin"
            className="flex min-w-0 items-center gap-2.5"
            onClick={() => setOpenGroup(null)}
          >
            <img
              src="/assets/logo-square.jpg"
              alt="OtoBeyinPazari"
              className="h-8 w-8 shrink-0 rounded-lg border border-white/15 bg-white object-contain p-0.5"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight">
                OtoBeyinPazari
              </p>
              <p className="text-[10px] font-medium uppercase tracking-wider text-orange-400">
                Test &amp; Operasyon
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <span className="hidden rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-slate-200 md:inline-flex">
              {user ? ROLE_LABELS[user.role] || user.role : ""}
            </span>
            <div className="hidden max-w-44 items-center gap-2 lg:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-orange-500/20 text-[11px] font-extrabold text-orange-300 ring-1 ring-orange-400/30">
                {(user?.fullName || user?.email || "A")
                  .split(" ")
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part) => part[0])
                  .join("")
                  .toUpperCase()}
              </span>
              <div className="min-w-0 text-right">
                <p className="truncate text-xs font-semibold text-white">
                  {user?.fullName || user?.email}
                </p>
                <p className="truncate text-[10px] text-slate-400">
                  {user?.email}
                </p>
              </div>
            </div>
            <AdminPreferences />
            <AdminCommandPalette />
            <PwaInstallButton
              variant="compact"
              label="Kur"
              appTitle="OtoBeyin Admin & Test Merkezi"
              className="hidden sm:inline-flex"
            />
            <Link
              href="/"
              target="_blank"
              aria-label="Siteyi yeni sekmede aç"
              className="hidden h-11 w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:inline-flex"
            >
              <ExternalLink className="h-4 w-4" />
            </Link>
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex h-11 w-11 items-center justify-center gap-1.5 rounded-lg bg-white/10 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:bg-rose-600/90 hover:text-white disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:w-auto sm:px-3"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">
                {loggingOut ? "Çıkılıyor..." : "Çıkış"}
              </span>
            </button>
          </div>
        </div>

        {/* Alt satır: kategori başlıkları (açılır menüler) */}
        <nav
          ref={navRef}
          aria-label="Admin modülleri"
          className="relative mx-auto hidden max-w-[1440px] flex-wrap items-center gap-1 border-t border-white/5 px-4 py-1.5 sm:px-6 lg:flex"
        >
          {filterGroupsForRole(user?.role).map((group) => {
            const active = isGroupActive(group.items);

            if (group.items.length === 1) {
              const item = group.items[0];
              const Icon = item.icon;
              return (
                <Link
                  key={group.label}
                  href={item.href}
                  className={`${NAV_LINK} ${
                    active ? "bg-orange-700 text-white" : ""
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {group.label === "GENEL" ? item.label : group.label}
                </Link>
              );
            }

            const isOpen = openGroup === group.label;
            return (
              <div
                key={group.label}
                className="relative"
                onMouseEnter={(event) => {
                  cancelClose();
                  const button = event.currentTarget.querySelector("button");
                  const navRect = navRef.current?.getBoundingClientRect();
                  if (button && navRect) {
                    setMenuLeft(
                      Math.max(
                        0,
                        Math.min(
                          button.getBoundingClientRect().left - navRect.left,
                          navRect.width - 288
                        )
                      )
                    );
                  }
                  setOpenGroup(group.label);
                }}
                onMouseLeave={scheduleClose}
              >
                <button
                  type="button"
                  aria-haspopup="true"
                  aria-expanded={isOpen}
                  onClick={() => setOpenGroup(isOpen ? null : group.label)}
                  onKeyDown={(event) => {
                    if (event.key === "ArrowDown") {
                      event.preventDefault();
                      setOpenGroup(group.label);
                    }
                  }}
                  className={`${NAV_LINK} ${
                    active || isOpen ? "bg-white/10 text-white" : ""
                  }`}
                >
                  {group.label}
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      isOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

              </div>
            );
          })}

          {openGroup && (
            <div
              role="menu"
              aria-label={`${openGroup} menüsü`}
              onMouseEnter={cancelClose}
              onMouseLeave={scheduleClose}
              style={{ "--menu-left": `${menuLeft}px` } as React.CSSProperties}
              className="absolute left-0 right-0 top-full z-50 mt-1 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl sm:left-[var(--menu-left,1rem)] sm:right-auto sm:w-72"
            >
              {(filterGroupsForRole(user?.role).find((group) => group.label === openGroup)?.items ?? []).map(
                (item) => {
                  const Icon = item.icon;
                  const itemActive = isActiveLink(item.href, item.exact);
                  return (
                    <Link
                      key={item.href}
                      role="menuitem"
                      href={item.href}
                      onClick={() => setOpenGroup(null)}
                      className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
                        itemActive
                          ? "bg-orange-50 text-orange-800"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          itemActive ? "text-orange-600" : "text-slate-400"
                        }`}
                      />
                      <span className="truncate">{item.label}</span>
                    </Link>
                  );
                }
              )}
            </div>
          )}

          <span className="ml-auto hidden items-center gap-1.5 text-[10px] font-semibold text-emerald-400 sm:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Canlı
          </span>
        </nav>
      </header>

      <Sheet
        open={mobileNavOpen}
        onOpenChange={setMobileNavOpen}
        side="right"
        title="Admin Menüsü"
        description={
          user
            ? `${user.fullName || user.email} · ${ROLE_LABELS[user.role] || user.role}`
            : undefined
        }
      >
        <div className="flex flex-col gap-5">
          <nav aria-label="Admin modülleri" className="flex flex-col gap-4">
            {filterGroupsForRole(user?.role).map((group) => (
              <div key={group.label}>
                <p className="px-1 pb-1.5 text-[10px] font-bold uppercase tracking-widest text-slate-400">
                  {group.label}
                </p>
                <div className="flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const Icon = item.icon;
                    const active = isActiveLink(item.href, item.exact);
                    return (
                      <SheetClose asChild key={item.href}>
                        <Link
                          href={item.href}
                          aria-current={active ? "page" : undefined}
                          className={`flex min-h-[44px] items-center gap-2.5 rounded-lg px-3 text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 ${
                            active
                              ? "bg-orange-50 text-orange-800"
                              : "text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          <Icon
                            className={`h-4 w-4 shrink-0 ${
                              active ? "text-orange-600" : "text-slate-400"
                            }`}
                          />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      </SheetClose>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>

          <div className="flex flex-col gap-2 border-t border-slate-200 pt-4">
            <PwaInstallButton
              variant="dark"
              label="Uygulamayı Kur"
              appTitle="OtoBeyin Admin & Test Merkezi"
            />
            <button
              type="button"
              onClick={handleLogout}
              disabled={loggingOut}
              className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3 text-sm font-semibold text-rose-700 transition-colors hover:bg-rose-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 disabled:opacity-50"
            >
              <LogOut className="h-4 w-4" />
              {loggingOut ? "Çıkılıyor..." : "Çıkış"}
            </button>
          </div>
        </div>
      </Sheet>

      <main className="flex-1">
        <motion.div
          key={pathname}
          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={
            reducedMotion
              ? { duration: 0 }
              : { duration: 0.22, ease: [0.23, 1, 0.32, 1] }
          }
          className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8"
        >
          {children}
        </motion.div>
      </main>

      <Toaster
        position="bottom-right"
        theme="dark"
        richColors
        closeButton
        toastOptions={{ duration: 3500 }}
      />
    </div>
  );
}
