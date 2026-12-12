"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import {
  Calculator,
  LayoutDashboard,
  Monitor,
  Moon,
  PackagePlus,
  Settings2,
  SlidersHorizontal,
  Store,
  Sun,
  X,
} from "lucide-react";

type ThemeMode = "system" | "light" | "dark";
type Density = "comfortable" | "compact";

const THEME_KEY = "obp-admin-theme";
const DENSITY_KEY = "obp-admin-density";

const THEME_OPTIONS: { value: ThemeMode; label: string; icon: typeof Sun }[] = [
  { value: "system", label: "Sistem", icon: Monitor },
  { value: "light", label: "Açık", icon: Sun },
  { value: "dark", label: "Koyu", icon: Moon },
];

const DENSITY_OPTIONS: { value: Density; label: string }[] = [
  { value: "comfortable", label: "Rahat" },
  { value: "compact", label: "Sıkı" },
];

const QUICK_LINKS = [
  { href: "/admin/talepler", label: "Talepler", icon: LayoutDashboard },
  { href: "/admin/urunler", label: "Ürün Kataloğu", icon: Store },
  { href: "/admin/muhasebe", label: "Ön Muhasebe", icon: Calculator },
  { href: "/admin/ayarlar", label: "Sistem Ayarları", icon: Settings2 },
];

function readTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark" || stored === "system") {
      return stored;
    }
  } catch {
    // private mode
  }
  return "system";
}

function readDensity(): Density {
  try {
    const stored = localStorage.getItem(DENSITY_KEY);
    if (stored === "compact" || stored === "comfortable") return stored;
  } catch {
    // private mode
  }
  return "comfortable";
}

export function AdminPreferences() {
  // İlk render'da senkron oku; effect sırası yarışı localStorage'ı ezmesin.
  const [theme, setTheme] = useState<ThemeMode>(readTheme);
  const [density, setDensity] = useState<Density>(readDensity);

  useEffect(() => {
    const root = document.documentElement;
    const resolved =
      theme === "system"
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
          ? "dark"
          : "light"
        : theme;
    root.dataset.adminTheme = resolved;
    root.dataset.adminDensity = density;
    try {
      localStorage.setItem(THEME_KEY, theme);
      localStorage.setItem(DENSITY_KEY, density);
    } catch {
      // ignore
    }
  }, [theme, density]);

  return (
    <Dialog.Root>
      <Tooltip.Provider delayDuration={300}>
        <Tooltip.Root>
          <Tooltip.Trigger asChild>
            <Dialog.Trigger asChild>
              <button
                type="button"
                aria-label="Görünüm ve hızlı işlemler"
                className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            </Dialog.Trigger>
          </Tooltip.Trigger>
          <Tooltip.Portal>
            <Tooltip.Content
              sideOffset={6}
              className="z-[130] rounded-lg bg-navy-900 px-2.5 py-1.5 text-[11px] font-semibold text-white shadow-lg"
            >
              Görünüm &amp; hızlı işlemler
              <Tooltip.Arrow className="fill-navy-900" />
            </Tooltip.Content>
          </Tooltip.Portal>
        </Tooltip.Root>
      </Tooltip.Provider>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[115] bg-navy-950/60 backdrop-blur-xs data-[state=open]:animate-[obpFadeIn_150ms_ease-out]" />
        <Dialog.Content
          className="admin-shell obp-safe-top fixed inset-y-0 right-0 z-[120] flex w-[min(22rem,92vw)] flex-col border-l border-slate-200 bg-white shadow-2xl data-[state=open]:animate-[obpDrawerIn_220ms_cubic-bezier(0.23,1,0.32,1)]"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-navy-950 px-5 py-4 text-white">
            <div>
              <Dialog.Title className="text-sm font-extrabold">
                Görünüm &amp; Hızlı İşlemler
              </Dialog.Title>
              <Dialog.Description className="text-[11px] text-slate-400">
                Tercihler bu tarayıcıda saklanır
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Paneli kapat"
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-white/10 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
            >
              <X className="h-4 w-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 space-y-6 overflow-y-auto p-5">
            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                Tema
              </h3>
              <div className="mt-2 grid grid-cols-3 gap-1.5">
                {THEME_OPTIONS.map((option) => {
                  const Icon = option.icon;
                  const active = theme === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setTheme(option.value)}
                      aria-pressed={active}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        active
                          ? "border-orange-500 bg-orange-50 text-orange-800"
                          : "border-slate-200 bg-white text-slate-600 hover:border-orange-300"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                Yoğunluk
              </h3>
              <div className="mt-2 grid grid-cols-2 gap-1.5">
                {DENSITY_OPTIONS.map((option) => {
                  const active = density === option.value;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      onClick={() => setDensity(option.value)}
                      aria-pressed={active}
                      className={`rounded-lg border px-2 py-2 text-[11px] font-bold transition-colors ${
                        active
                          ? "border-navy-900 bg-navy-900 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:border-navy-300"
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="text-[11px] font-bold uppercase tracking-widest text-slate-500">
                Hızlı İşlemler
              </h3>
              <div className="mt-2 space-y-1">
                {QUICK_LINKS.map((link) => {
                  const Icon = link.icon;
                  return (
                    <Dialog.Close asChild key={link.href}>
                      <Link
                        href={link.href}
                        className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-100"
                      >
                        <Icon className="h-4 w-4 text-slate-400" />
                        {link.label}
                      </Link>
                    </Dialog.Close>
                  );
                })}
              </div>
            </section>

            <Link
              href="/admin/urunler"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-orange-600 px-3 py-2.5 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-orange-700 active:scale-[0.97]"
            >
              <PackagePlus className="h-4 w-4" />
              Yeni Ürün Ekle
            </Link>
          </div>

          <p className="border-t border-slate-200 px-5 py-3 text-[10px] text-slate-500">
            Klavye: ⌘K komut paleti · Esc kapat
          </p>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
