"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { motion, AnimatePresence } from "motion/react";
import {
  Activity,
  BarChart3,
  Building2,
  Calculator,
  Contact,
  Database,
  ExternalLink,
  FileText,
  FlaskConical,
  LayoutDashboard,
  LayoutTemplate,
  PackageCheck,
  ReceiptText,
  Search,
  Settings,
  Store,
} from "lucide-react";

const ITEMS = [
  {
    group: "Modüller",
    items: [
      { label: "Kontrol Paneli", href: "/admin", icon: LayoutDashboard },
      { label: "Talepler", href: "/admin/talepler", icon: Activity },
      { label: "Siparişler", href: "/admin/siparisler", icon: PackageCheck },
      { label: "Test Lab", href: "/admin/test-lab", icon: FlaskConical },
      { label: "Tedarikçiler", href: "/admin/tedarikciler", icon: Building2 },
      { label: "Ürün & Stok", href: "/admin/urunler", icon: Store },
      { label: "Parça Arşivi", href: "/admin/arsiv", icon: Database },
      {
        label: "Sayfa İçerikleri",
        href: "/admin/icerik/sayfalar",
        icon: LayoutTemplate,
      },
    ],
  },
  {
    group: "Muhasebe",
    items: [
      {
        label: "Muhasebe Özeti",
        href: "/admin/muhasebe",
        icon: Calculator,
      },
      {
        label: "Tedarikçi Yönetimi",
        href: "/admin/muhasebe/tedarikciler",
        icon: Building2,
      },
      {
        label: "Giderler",
        href: "/admin/muhasebe/giderler",
        icon: ReceiptText,
      },
      {
        label: "E-Fatura",
        href: "/admin/muhasebe/e-fatura",
        icon: FileText,
      },
    ],
  },
  {
    group: "Analytics & SEO",
    items: [
      { label: "Analytics Genel Bakış", href: "/admin/analytics", icon: BarChart3 },
      {
        label: "Isı Haritası",
        href: "/admin/analytics/isi-haritasi",
        icon: Activity,
      },
      { label: "Rakip Takip", href: "/admin/analytics/rakipler", icon: Building2 },
      {
        label: "SEO Denetimi",
        href: "/admin/analytics/seo-denetimi",
        icon: Search,
      },
    ],
  },
  {
    group: "Ayarlar",
    items: [
      { label: "Sistem Ayarları", href: "/admin/ayarlar", icon: Settings },
      { label: "Firma Bilgileri", href: "/admin/firma", icon: Contact },
    ],
  },
] as const;

export function AdminCommandPalette() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setOpen((value) => !value);
      }
      if (event.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  function go(href: string, external = false) {
    setOpen(false);
    if (external) {
      window.open(href, "_blank", "noopener,noreferrer");
      return;
    }
    router.push(href);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="hidden items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white sm:inline-flex"
        aria-label="Komut paletini aç"
      >
        <Search className="h-3.5 w-3.5" />
        <span>Ara</span>
        <kbd className="rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200">
          ⌘K
        </kbd>
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            className="fixed inset-0 z-[120] flex items-start justify-center bg-navy-950/70 p-4 pt-[12vh] backdrop-blur-sm"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
              onClick={(event) => event.stopPropagation()}
              className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            >
              <Command
                label="Admin komut paleti"
                loop
                className="[&_[cmdk-group-heading]]:px-4 [&_[cmdk-input]]:h-12"
              >
                <div className="flex items-center gap-2 border-b border-slate-200 px-4">
                  <Search className="h-4 w-4 shrink-0 text-slate-400" />
                  <Command.Input
                    autoFocus
                    placeholder="Modül, sayfa veya işlem ara..."
                    className="h-12 w-full border-0 bg-transparent text-sm text-navy-900 outline-none placeholder:text-slate-400"
                  />
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[10px] text-slate-500">
                    ESC
                  </kbd>
                </div>
                <Command.List className="max-h-[55vh] overflow-y-auto p-2">
                  <Command.Empty className="px-4 py-6 text-center text-sm text-slate-500">
                    Sonuç bulunamadı.
                  </Command.Empty>
                  {ITEMS.map((group) => (
                    <Command.Group
                      key={group.group}
                      heading={group.group}
                      className="px-1 py-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-slate-400"
                    >
                      {group.items.map((item) => {
                        const Icon = item.icon;
                        return (
                          <Command.Item
                            key={item.href}
                            value={`${item.label} ${item.href}`}
                            onSelect={() => go(item.href)}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 data-[selected=true]:bg-orange-50 data-[selected=true]:text-orange-800"
                          >
                            <Icon className="h-4 w-4 text-slate-400" />
                            <span>{item.label}</span>
                          </Command.Item>
                        );
                      })}
                    </Command.Group>
                  ))}
                  <Command.Group
                    heading="Site"
                    className="px-1 py-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[10px] [&_[cmdk-group-heading]]:font-bold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-widest [&_[cmdk-group-heading]]:text-slate-400"
                  >
                    <Command.Item
                      value="Siteyi aç yeni sekme"
                      onSelect={() => go("/", true)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 data-[selected=true]:bg-orange-50 data-[selected=true]:text-orange-800"
                    >
                      <ExternalLink className="h-4 w-4 text-slate-400" />
                      <span>Siteyi yeni sekmede aç</span>
                    </Command.Item>
                  </Command.Group>
                </Command.List>
              </Command>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
