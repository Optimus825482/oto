"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { AlertTriangle, CheckCircle2, FlaskConical, PackageMinus, Truck } from "lucide-react";
import { useLiveRefresh } from "@/lib/useLiveRefresh";

interface Alerts {
  pendingTests: { count: number; stale: number };
  delayedCargo: {
    count: number;
    items: { orderNo: string; status: string; days: number }[];
  };
  lowStock: { count: number; items: { name: string; quantity: number }[] };
}

/** Kontrol paneli uyarıları: bekleyen test, geciken kargo, düşük stok. */
export function AdminAlertsCard() {
  const [alerts, setAlerts] = useState<Alerts | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/dashboard", { cache: "no-store" });
      if (!res.ok) return;
      const json = await res.json();
      setAlerts((json.alerts as Alerts | null) ?? null);
    } catch {
      /* uyarılar kritik değil; sessizce geç */
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);
  useLiveRefresh(() => void load());

  if (!alerts) return null;

  const rows = [
    {
      key: "tests",
      icon: FlaskConical,
      active: alerts.pendingTests.count > 0,
      href: "/admin/test-lab",
      title: `${alerts.pendingTests.count} test bekliyor`,
      detail:
        alerts.pendingTests.stale > 0
          ? `${alerts.pendingTests.stale} tanesi 2 günden uzun süredir test labında`
          : "Test labındaki siparişler",
      danger: alerts.pendingTests.stale > 0,
    },
    {
      key: "cargo",
      icon: Truck,
      active: alerts.delayedCargo.count > 0,
      href: "/admin/siparisler",
      title: `${alerts.delayedCargo.count} geciken kargo`,
      detail: alerts.delayedCargo.items
        .slice(0, 3)
        .map((i) => `${i.orderNo} (${i.days} gün)`)
        .join(", "),
      danger: true,
    },
    {
      key: "stock",
      icon: PackageMinus,
      active: alerts.lowStock.count > 0,
      href: "/admin/urunler",
      title: `${alerts.lowStock.count} üründe düşük stok`,
      detail: alerts.lowStock.items
        .map((i) => `${i.name} (${i.quantity})`)
        .join(", "),
      danger: false,
    },
  ];
  const activeRows = rows.filter((r) => r.active);

  if (activeRows.length === 0) {
    return (
      <section
        aria-label="Uyarılar"
        className="flex items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
      >
        <CheckCircle2 className="h-4 w-4 shrink-0" />
        Bekleyen uyarı yok: test, kargo ve stok durumu normal.
      </section>
    );
  }

  return (
    <section
      aria-label="Uyarılar"
      className="rounded-2xl border border-amber-200 bg-amber-50/60 p-4"
    >
      <h2 className="flex items-center gap-2 text-sm font-bold text-navy-900">
        <AlertTriangle className="h-4 w-4 text-amber-600" />
        Dikkat Gerektirenler
      </h2>
      <ul className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
        {activeRows.map((row) => {
          const Icon = row.icon;
          return (
            <li key={row.key}>
              <Link
                href={row.href}
                className="flex h-full items-start gap-3 rounded-xl border border-amber-200 bg-white p-3 transition-colors hover:border-orange-300"
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    row.danger ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-navy-900">{row.title}</span>
                  <span className="block truncate text-xs text-slate-500">{row.detail}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
