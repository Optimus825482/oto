"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Boxes, FileCheck2, Microscope, PackageSearch, ShieldCheck, Smartphone, Store } from "lucide-react";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import { PART_CATEGORIES } from "@/types/domain";

const WRAP = "max-w-6xl mx-auto px-4 sm:px-6";
const BUTTON =
  "inline-flex items-center justify-center rounded-xl px-5 py-3 text-sm font-bold transition-transform duration-150 ease-out active:scale-[0.97] cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500";

function SectionTitle({ id, overline, title }: { id: string; overline: string; title: string }) {
  return (
    <div className="max-w-xl space-y-2">
      <p className="text-xs font-bold tracking-widest text-orange-600">{overline}</p>
      <h2 id={id} className="text-2xl sm:text-3xl font-extrabold text-navy-900 text-balance">
        {title}
      </h2>
    </div>
  );
}

const PILLARS = [
  [Store, "Tedarikçi ağı", "Talebiniz onaylı tedarikçilere tek seferde iletilir. Tek tek aramanız gerekmez."],
  [Microscope, "Test laboratuvarı", "Her parça size gönderilmeden önce tezgâh testinden geçer."],
  [FileCheck2, "Belgeli teslimat", "E-faturanız ve QR kodlu test sertifikanız parçayla birlikte düzenlenir."],
  [ShieldCheck, "14 gün iade", "Teslimattan sonra 14 gün uyum ve iade güvencesi."],
] as const;

export interface PlatformSectionsProps {
  initialCategory?: string;
  catalogSlot?: React.ReactNode;
}

const CATEGORY_EVENT = "obp:category";

export function PlatformSections({
  initialCategory = "ALL",
  catalogSlot,
}: PlatformSectionsProps) {
  const router = useRouter();
  const [selectedCategory, setSelectedCategory] =
    React.useState(initialCategory);

  function selectCategory(code: string) {
    setSelectedCategory(code);
    // Katalog adası ayrı bileşen; seçim olayla taşınır.
    window.dispatchEvent(new CustomEvent(CATEGORY_EVENT, { detail: code }));
    document.getElementById("katalog")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }
  const [code, setCode] = useState("");

  function handleTrack(e: React.FormEvent) {
    e.preventDefault();
    const target = code.trim().toUpperCase();
    if (target) router.push(`/takip/${encodeURIComponent(target)}`);
  }

  return (
    <>
      <section aria-labelledby="platform-baslik" className={`${WRAP} py-14 sm:py-20 space-y-8`}>
        <SectionTitle id="platform-baslik" overline="PLATFORM" title="Arayan, tedarikçi ve test merkezi tek yerde" />
        <ul className="grid gap-px overflow-hidden rounded-2xl border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4">
          {PILLARS.map(([Icon, title, text]) => (
            <li key={title} className="bg-white p-6 space-y-3">
              <Icon className="w-6 h-6 text-orange-500" aria-hidden="true" />
              <h3 className="text-base font-bold text-navy-900">{title}</h3>
              <p className="text-sm leading-relaxed text-slate-600">{text}</p>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="kategori-baslik" className="border-y border-slate-200 bg-white">
        <div className={`${WRAP} py-14 sm:py-20 space-y-8`}>
          <div className="space-y-2">
            <SectionTitle id="kategori-baslik" overline="PARÇA GRUPLARI" title="Hangi elektronik parçaları buluyoruz?" />
            <p className="text-sm text-slate-600">
              Bir kategoriye dokunun; aşağıdaki canlı katalog o gruba göre filtrelensin.
            </p>
          </div>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {PART_CATEGORIES.map((cat) => {
              const active = selectedCategory === cat.code;
              return (
                <li key={cat.code}>
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => selectCategory(cat.code)}
                    className={`flex w-full items-center gap-3 rounded-xl border px-4 py-3 text-left transition-[transform,border-color,background-color] duration-150 ease-out active:scale-[0.98] cursor-pointer motion-reduce:transition-none ${
                      active
                        ? "border-orange-500 bg-orange-50"
                        : "border-slate-200 bg-white hover:border-orange-400"
                    }`}
                  >
                    <Boxes
                      className={`w-4 h-4 shrink-0 ${active ? "text-orange-600" : "text-navy-700"}`}
                      aria-hidden="true"
                    />
                    <span className="min-w-0 text-sm font-semibold text-navy-900">{cat.label}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>

      {catalogSlot}

      <section aria-label="Takip ve uygulama" className={`${WRAP} py-14 sm:py-20 grid gap-5 lg:grid-cols-2`}>
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
          <PackageSearch className="w-6 h-6 text-orange-500" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold text-navy-900">Talebinizi takip edin</h2>
            <p className="text-sm text-slate-600">SMS ile gelen takip numarasıyla her aşamayı görün.</p>
          </div>
          <form onSubmit={handleTrack} className="flex flex-col gap-2 sm:flex-row">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              aria-label="Takip numarası"
              placeholder="OBP-000000"
              required
              className="min-w-0 flex-1 rounded-xl border border-slate-300 px-4 py-3 text-base font-mono uppercase focus:border-orange-500 focus:outline-none"
            />
            <button type="submit" className={`${BUTTON} bg-navy-900 text-white`}>
              Sorgula
            </button>
          </form>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 space-y-4">
          <Smartphone className="w-6 h-6 text-orange-500" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-xl font-extrabold text-navy-900">Uygulama olarak kullanın</h2>
            <p className="text-sm text-slate-600">
              OtoBeyinPazari&apos;nı telefonunuzun ana ekranına ekleyin; talep ve takip tek dokunuş uzağınızda olsun.
            </p>
          </div>
          <PwaInstallButton label="Uygulamayı Kur" appTitle="OtoBeyinPazari.com" />
        </div>
      </section>

      <section aria-labelledby="tedarikci-baslik" className="bg-navy-950 text-white">
        <div className={`${WRAP} py-12 sm:py-16 flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between`}>
          <div className="max-w-xl space-y-2">
            <h2 id="tedarikci-baslik" className="text-2xl font-extrabold text-balance">
              Beyin tedarikçisi misiniz?
            </h2>
            <p className="text-sm text-slate-300">
              Ağa katılın, uzmanlık alanınıza uyan talepleri panelinizde görün ve fiyat verin.
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Link href="/tedarikci-basvuru" className={`${BUTTON} bg-orange-500 text-white`}>
              Tedarikçi Ol
            </Link>
            <Link href="/giris" className={`${BUTTON} border border-white/20 text-white`}>
              Tedarikçi Girişi
            </Link>
          </div>
        </div>
      </section>
    </>
  );
}
