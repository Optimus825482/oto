"use client";

import React from "react";

export interface PublicSystemSettings {
  enableCoreExchange: boolean;
  coreDepositAmount: number;
  enableVinProgramming: boolean;
  vinProgrammingFee: number;
  enableB2bDealers: boolean;
  b2bDiscountPercent: number;
}

export const DEFAULT_PUBLIC_SETTINGS: PublicSystemSettings = {
  enableCoreExchange: true,
  coreDepositAmount: 1500,
  enableVinProgramming: true,
  vinProgrammingFee: 1500,
  enableB2bDealers: true,
  b2bDiscountPercent: 8,
};

export async function fetchPublicSettings(): Promise<PublicSystemSettings> {
  try {
    const res = await fetch("/api/settings/public", { cache: "no-store" });
    if (!res.ok) return DEFAULT_PUBLIC_SETTINGS;
    const data = await res.json();
    const raw = data?.settings ?? data;
    if (!raw || typeof raw !== "object") return DEFAULT_PUBLIC_SETTINGS;
    return {
      enableCoreExchange:
        typeof raw.enableCoreExchange === "boolean"
          ? raw.enableCoreExchange
          : DEFAULT_PUBLIC_SETTINGS.enableCoreExchange,
      coreDepositAmount:
        typeof raw.coreDepositAmount === "number"
          ? raw.coreDepositAmount
          : DEFAULT_PUBLIC_SETTINGS.coreDepositAmount,
      enableVinProgramming:
        typeof raw.enableVinProgramming === "boolean"
          ? raw.enableVinProgramming
          : DEFAULT_PUBLIC_SETTINGS.enableVinProgramming,
      vinProgrammingFee:
        typeof raw.vinProgrammingFee === "number"
          ? raw.vinProgrammingFee
          : DEFAULT_PUBLIC_SETTINGS.vinProgrammingFee,
      enableB2bDealers:
        typeof raw.enableB2bDealers === "boolean"
          ? raw.enableB2bDealers
          : DEFAULT_PUBLIC_SETTINGS.enableB2bDealers,
      b2bDiscountPercent:
        typeof raw.b2bDiscountPercent === "number"
          ? raw.b2bDiscountPercent
          : DEFAULT_PUBLIC_SETTINGS.b2bDiscountPercent,
    };
  } catch {
    return DEFAULT_PUBLIC_SETTINGS;
  }
}

const STEPS = [
  ["Talep gönderin", "Parça veya şase numarası ile telefonunuz yeterli."],
  ["Parçayı bulalım", "Stoğumuza bakar, yoksa tedarikçi ağımıza sorarız."],
  ["Fiyat SMS ile gelsin", "Size tek bir fiyat iletiriz; onaylarsanız güvenli ödeme yaparsınız."],
  ["Test edilip gönderilsin", "Parça test edilir, faturalı olarak adresinize gönderilir."],
];

export function HowItWorksSection() {
  return (
    <section id="nasil-calisir" aria-labelledby="nasil-calisir-baslik" className="scroll-mt-24 space-y-8">
      <div className="space-y-2">
        <p className="text-xs font-bold tracking-widest text-orange-600">SÜREÇ</p>
        <h2 id="nasil-calisir-baslik" className="text-2xl sm:text-3xl font-extrabold text-navy-900">
          Nasıl çalışır?
        </h2>
      </div>
      <ol className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="border-t-2 border-navy-900 pt-4 space-y-2">
            <span className="font-mono text-sm font-bold text-orange-600">0{i + 1}</span>
            <h3 className="text-base font-bold text-navy-900">{title}</h3>
            <p className="text-sm leading-relaxed text-slate-600">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
