"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Command } from "cmdk";
import { Sheet } from "@/components/ui/Sheet";
import {
  BarChart3,
  Building2,
  Calculator,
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
  Package,
  PackageCheck,
  Plug,
  ReceiptText,
  Search,
  Sparkles,
  RotateCcw,
  ScrollText,
  Store,
  UserCog,
  Users,
} from "lucide-react";

const ITEMS = [
  {
    group: "Modüller",
    items: [
      { label: "Kontrol Paneli", href: "/admin", icon: LayoutDashboard },
      { label: "Talepler", href: "/admin/talepler", icon: Inbox },
      { label: "Siparişler", href: "/admin/siparisler", icon: PackageCheck },
      { label: "İadeler", href: "/admin/iadeler", icon: RotateCcw },
      { label: "Müşteriler", href: "/admin/musteriler", icon: Users },
      { label: "Test Lab", href: "/admin/test-lab", icon: FlaskConical },
      { label: "Tedarikçiler", href: "/admin/tedarikciler", icon: Building2 },
      { label: "Ürün & Stok", href: "/admin/urunler", icon: Store },
      { label: "Beyin Stoğu", href: "/admin/stok", icon: Package },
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
      {
        label: "Başvurular",
        href: "/admin/muhasebe/basvurular",
        icon: ClipboardList,
      },
    ],
  },
  {
    group: "Analytics & SEO",
    items: [
      { label: "Genel Bakış", href: "/admin/analytics", icon: BarChart3 },
      {
        label: "Isı Haritası",
        href: "/admin/analytics/isi-haritasi",
        icon: Flame,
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
    group: "Sistem",
    items: [
      { label: "Firma Bilgileri", href: "/admin/firma", icon: Contact },
      { label: "Entegrasyonlar", href: "/admin/ayarlar", icon: Plug },
      { label: "Ek Hizmetler", href: "/admin/ek-hizmetler", icon: Sparkles },
      { label: "Kullanıcılar", href: "/admin/kullanicilar", icon: UserCog },
      {
        label: "Denetim Kaydı",
        href: "/admin/denetim-kaydi",
        icon: ScrollText,
      },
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
        className="inline-flex h-11 items-center gap-2 rounded-lg border border-white/10 bg-white/5 px-2.5 text-xs font-semibold text-slate-300 transition-colors hover:border-white/20 hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500 sm:px-3"
        aria-label="Komut paletini aç"
      >
        <Search className="h-3.5 w-3.5" />
        <span className="hidden sm:inline">Ara</span>
        <kbd className="hidden items-center rounded border border-white/15 bg-white/10 px-1.5 py-0.5 font-mono text-[10px] text-slate-200 sm:inline-flex">
          ⌘K
        </kbd>
      </button>

      <Sheet
        open={open}
        onOpenChange={(o) => setOpen(o)}
        side="responsive"
        title="Komut Paleti"
        hideTitle
        className="[--obp-sheet-max:36rem]"
        bodyClassName="obp-sheet-body--flush"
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
      </Sheet>
    </>
  );
}
