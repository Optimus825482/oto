"use client";

import React, { useState } from "react";
import { Sparkles } from "lucide-react";
import { CoreExchangePanel } from "@/components/admin/services/CoreExchangePanel";
import { VinProgrammingPanel } from "@/components/admin/services/VinProgrammingPanel";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

const SERVICE_TABS = ["core-exchange", "vin-programming"] as const;
type ServiceTab = (typeof SERVICE_TABS)[number];

const SERVICE_TAB_LABELS: Record<ServiceTab, string> = {
  "core-exchange": "Eski Beyin İadesi (Core Exchange)",
  "vin-programming": "Şase Programlama & Klonlama",
};

function handleTabKeyDown(
  e: React.KeyboardEvent<HTMLDivElement>,
  current: ServiceTab,
  setTab: (tab: ServiceTab) => void
) {
  if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const index = SERVICE_TABS.indexOf(current);
  const nextIndex =
    e.key === "Home"
      ? 0
      : e.key === "End"
      ? SERVICE_TABS.length - 1
      : e.key === "ArrowRight"
      ? (index + 1) % SERVICE_TABS.length
      : (index - 1 + SERVICE_TABS.length) % SERVICE_TABS.length;
  const next = SERVICE_TABS[nextIndex];
  setTab(next);
  document.getElementById(`service-tab-${next}`)?.focus();
}

export default function ExtraServicesPage() {
  const [activeTab, setActiveTab] = useState<ServiceTab>("core-exchange");

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb items={[{ label: "Sistem" }, { label: "Ek Hizmetler" }]} />
      </div>
      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
          <Sparkles className="w-6 h-6 text-orange-500" />
          <span>Ek Hizmetler</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Talep formuna yansıyan, müşteriye duyurulan ve fiyatlandırılan özel
          hizmetler.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Ek hizmet sekmeleri"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
        onKeyDown={(e) => handleTabKeyDown(e, activeTab, setActiveTab)}
      >
        {SERVICE_TABS.map((tab) => (
          <button
            key={tab}
            type="button"
            role="tab"
            id={`service-tab-${tab}`}
            aria-selected={activeTab === tab}
            aria-controls={`service-tabpanel-${tab}`}
            tabIndex={activeTab === tab ? 0 : -1}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2.5 rounded-xl text-sm font-semibold transition-[background-color,color] duration-150 cursor-pointer ${
              activeTab === tab
                ? "bg-navy-950 text-white"
                : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
            }`}
          >
            {SERVICE_TAB_LABELS[tab]}
          </button>
        ))}
      </div>

      <div
        role="tabpanel"
        id="service-tabpanel-core-exchange"
        aria-labelledby="service-tab-core-exchange"
        hidden={activeTab !== "core-exchange"}
      >
        <CoreExchangePanel />
      </div>

      <div
        role="tabpanel"
        id="service-tabpanel-vin-programming"
        aria-labelledby="service-tab-vin-programming"
        hidden={activeTab !== "vin-programming"}
      >
        <VinProgrammingPanel />
      </div>
    </div>
  );
}
