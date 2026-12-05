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
  ["Fiyat SMS ile gelsin", "Stoğumuzda yoksa tedarikçilerimizden bulur, tek fiyat iletiriz."],
  ["Test edilmiş parça kapınızda", "Parça test edilir, faturalı gönderilir. 14 gün iade hakkınız var."],
];

export function HowItWorksSection() {
  return (
    <section id="nasil-calisir" aria-labelledby="nasil-calisir-baslik" className="scroll-mt-24 space-y-4">
      <h2 id="nasil-calisir-baslik" className="text-center text-lg font-extrabold text-navy-900">
        Nasıl çalışır?
      </h2>
      <ol className="grid gap-3 sm:grid-cols-3">
        {STEPS.map(([title, text], i) => (
          <li key={title} className="rounded-2xl border border-slate-200 bg-white p-4 space-y-1">
            <span className="text-xs font-bold text-orange-600">{i + 1}</span>
            <h3 className="text-sm font-bold text-navy-900">{title}</h3>
            <p className="text-sm text-slate-600">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
