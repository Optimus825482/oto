"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Building2,
  CheckCircle2,
  Cpu,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe2,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  MessageSquare,
  Phone,
  Presentation,
  RefreshCw,
  Repeat,
  Save,
  ScanLine,
  Settings,
  ShieldAlert,
  Truck,
  Wrench,
  XCircle,
} from "lucide-react";

interface SystemSettingsState {
  enableCoreExchange: boolean;
  coreDepositAmount: number;
  enableVinProgramming: boolean;
  vinProgrammingFee: number;
  enableB2bDealers: boolean;
  b2bDiscountPercent: number;
}

interface SupplierApplicationRow {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string | null;
  city: string;
  district: string | null;
  vehicleTypes: string[];
  specialtyBrands: string[];
  monthlyStock: string | null;
  note: string | null;
  status: string;
  createdAt: string;
}

interface B2BApplicationRow {
  id: string;
  serviceName: string;
  contactName: string;
  phone: string;
  email: string | null;
  city: string;
  taxNumber: string | null;
  monthlyVolume: string | null;
  specialtyBrands: string[];
  status: string;
  createdAt: string;
}

const DEFAULT_SETTINGS: SystemSettingsState = {
  enableCoreExchange: true,
  coreDepositAmount: 1500,
  enableVinProgramming: true,
  vinProgrammingFee: 1500,
  enableB2bDealers: true,
  b2bDiscountPercent: 8,
};

interface IntegrationSettingsState {
  smsProvider: string;
  netgsmUserCode: string;
  netgsmPassword: string;
  netgsmHeader: string;
  whatsappApiUrl: string;
  whatsappApiToken: string;
  cargoProvider: string;
  cargoApiKey: string;
  cargoApiSecret: string;
  vinApiUrl: string;
  vinApiKey: string;
}

const DEFAULT_INTEGRATIONS: IntegrationSettingsState = {
  smsProvider: "sandbox",
  netgsmUserCode: "",
  netgsmPassword: "",
  netgsmHeader: "",
  whatsappApiUrl: "",
  whatsappApiToken: "",
  cargoProvider: "sandbox",
  cargoApiKey: "",
  cargoApiSecret: "",
  vinApiUrl: "",
  vinApiKey: "",
};

const MAIN_TABS = ["services", "integrations", "applications"] as const;
type MainTab = (typeof MAIN_TABS)[number];

const INTEGRATION_TABS = ["sms", "whatsapp", "cargo", "vin"] as const;
type IntegrationTab = (typeof INTEGRATION_TABS)[number];

const INTEGRATION_TAB_LABELS: Record<IntegrationTab, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  cargo: "Kargo (EWB)",
  vin: "OEM & VIN",
};

function handleTabKeyDown<T extends string>(
  e: React.KeyboardEvent<HTMLDivElement>,
  tabs: readonly T[],
  current: T,
  setTab: (tab: T) => void,
  idPrefix: string
) {
  if (!["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) return;
  e.preventDefault();
  const index = tabs.indexOf(current);
  const nextIndex =
    e.key === "Home"
      ? 0
      : e.key === "End"
      ? tabs.length - 1
      : e.key === "ArrowRight"
      ? (index + 1) % tabs.length
      : (index - 1 + tabs.length) % tabs.length;
  const next = tabs[nextIndex];
  setTab(next);
  document.getElementById(`${idPrefix}${next}`)?.focus();
}

function StatusBadge({ status }: { status: string }) {
  if (status === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Onaylandı
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" />
        Reddedildi
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      Beklemede
    </span>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 border-transparent transition-colors focus:outline-none focus:ring-2 focus:ring-orange-500 focus:ring-offset-2 ${
        checked ? "bg-emerald-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition-transform ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

function formatDateTR(iso: string) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function SecretField({
  id,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  maxLength: number;
  placeholder?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={visible ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          maxLength={maxLength}
          placeholder={placeholder}
          autoComplete="new-password"
          className="w-full pl-3.5 pr-11 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? `${label} alanını gizle` : `${label} alanını göster`}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-slate-500 hover:text-navy-950 active:scale-[0.97] cursor-pointer"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
}

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<SystemSettingsState>(DEFAULT_SETTINGS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [integrations, setIntegrations] = useState<IntegrationSettingsState>(DEFAULT_INTEGRATIONS);
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [integrationsFeedback, setIntegrationsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [userRole, setUserRole] = useState<string | null>(null);

  const [activeMainTab, setActiveMainTab] = useState<MainTab>("services");
  const [activeIntegrationTab, setActiveIntegrationTab] =
    useState<IntegrationTab>("sms");
  const [activeTab, setActiveTab] = useState<"supplier" | "b2b">("supplier");
  const [supplierApps, setSupplierApps] = useState<SupplierApplicationRow[]>([]);
  const [b2bApps, setB2bApps] = useState<B2BApplicationRow[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [busyAppKey, setBusyAppKey] = useState<string | null>(null);
  const [appsFeedback, setAppsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const [settingsRes, meRes, integrationsRes] = await Promise.all([
        fetch("/api/admin/settings", { cache: "no-store" }),
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/admin/integrations", { cache: "no-store" }),
      ]);
      if (settingsRes.ok) {
        const data = await settingsRes.json();
        if (data?.settings) {
          setSettings(data.settings);
        }
      }
      if (integrationsRes.ok) {
        const data = await integrationsRes.json();
        if (data?.integrations) {
          setIntegrations(data.integrations);
        }
      }
      if (meRes.ok) {
        const meData = await meRes.json();
        setUserRole(meData?.user?.role ?? null);
      }
    } finally {
      setLoadingSettings(false);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    setLoadingApps(true);
    try {
      const res = await fetch("/api/admin/applications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setSupplierApps(data.supplierApplications ?? []);
        setB2bApps(data.b2bApplications ?? []);
      }
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
    loadApplications();
  }, [loadSettings, loadApplications]);

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setSettingsFeedback(null);

    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enableCoreExchange: settings.enableCoreExchange,
          coreDepositAmount: Number(settings.coreDepositAmount) || 0,
          enableVinProgramming: settings.enableVinProgramming,
          vinProgrammingFee: Number(settings.vinProgrammingFee) || 0,
          enableB2bDealers: settings.enableB2bDealers,
          b2bDiscountPercent: Number(settings.b2bDiscountPercent) || 0,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setSettingsFeedback({
          type: "error",
          text: data.error || "Sistem ayarları kaydedilemedi.",
        });
        return;
      }
      if (data?.settings) {
        setSettings(data.settings);
      }
      setSettingsFeedback({
        type: "success",
        text: "Yüksek kârlı modül ayarları başarıyla kaydedildi ve vitrine yansıtıldı.",
      });
    } catch {
      setSettingsFeedback({
        type: "error",
        text: "Ayarlar kaydedilirken bağlantı hatası oluştu.",
      });
    } finally {
      setSavingSettings(false);
    }
  }

  async function handleSaveIntegrations(e: React.FormEvent) {
    e.preventDefault();
    setSavingIntegrations(true);
    setIntegrationsFeedback(null);

    try {
      const res = await fetch("/api/admin/integrations", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(integrations),
      });
      const data = await res.json();
      if (!res.ok) {
        setIntegrationsFeedback({
          type: "error",
          text: data.error || "Entegrasyon ayarları kaydedilemedi.",
        });
        return;
      }
      if (data?.integrations) {
        setIntegrations(data.integrations);
      }
      setIntegrationsFeedback({
        type: "success",
        text: "Entegrasyon ayarları başarıyla kaydedildi.",
      });
    } catch {
      setIntegrationsFeedback({
        type: "error",
        text: "Entegrasyon ayarları kaydedilirken bağlantı hatası oluştu.",
      });
    } finally {
      setSavingIntegrations(false);
    }
  }

  async function handleUpdateApplicationStatus(
    type: "supplier" | "b2b",
    id: string,
    status: "APPROVED" | "REJECTED" | "PENDING"
  ) {
    const key = `${type}:${id}`;
    setBusyAppKey(key);
    setAppsFeedback(null);
    try {
      const res = await fetch("/api/admin/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type, id, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppsFeedback({
          type: "error",
          text: data.error || "Başvuru durumu güncellenemedi.",
        });
        return;
      }
      if (type === "supplier") {
        setSupplierApps((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status } : item))
        );
      } else {
        setB2bApps((prev) =>
          prev.map((item) => (item.id === id ? { ...item, status } : item))
        );
      }
      setAppsFeedback({
        type: "success",
        text:
          status === "APPROVED"
            ? "Başvuru onaylandı."
            : status === "REJECTED"
            ? "Başvuru reddedildi."
            : "Başvuru beklemede durumuna alındı.",
      });
    } catch {
      setAppsFeedback({
        type: "error",
        text: "Durum güncellenirken bir hata oluştu.",
      });
    } finally {
      setBusyAppKey(null);
    }
  }

  const pendingSuppliers = supplierApps.filter((a) => a.status === "PENDING").length;
  const pendingB2b = b2bApps.filter((a) => a.status === "PENDING").length;
  const isAdmin = userRole === "ADMIN";

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-navy-950">
            Ayarlar ve Başvurular
          </h1>
        </div>
      </div>

      {/* Top Tabs */}
      <div
        role="tablist"
        aria-label="Ayarlar sekmeleri"
        className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xs"
        onKeyDown={(e) =>
          handleTabKeyDown(e, MAIN_TABS, activeMainTab, setActiveMainTab, "admin-tab-")
        }
      >
        <button
          type="button"
          role="tab"
          id="admin-tab-services"
          aria-selected={activeMainTab === "services"}
          aria-controls="admin-tabpanel-services"
          tabIndex={activeMainTab === "services" ? 0 : -1}
          onClick={() => setActiveMainTab("services")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
            activeMainTab === "services"
              ? "bg-navy-950 text-white"
              : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>Ek Hizmetler</span>
        </button>
        <button
          type="button"
          role="tab"
          id="admin-tab-integrations"
          aria-selected={activeMainTab === "integrations"}
          aria-controls="admin-tabpanel-integrations"
          tabIndex={activeMainTab === "integrations" ? 0 : -1}
          onClick={() => setActiveMainTab("integrations")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
            activeMainTab === "integrations"
              ? "bg-navy-950 text-white"
              : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Entegrasyonlar</span>
        </button>
        <button
          type="button"
          role="tab"
          id="admin-tab-applications"
          aria-selected={activeMainTab === "applications"}
          aria-controls="admin-tabpanel-applications"
          tabIndex={activeMainTab === "applications" ? 0 : -1}
          onClick={() => setActiveMainTab("applications")}
          className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold cursor-pointer ${
            activeMainTab === "applications"
              ? "bg-navy-950 text-white"
              : "text-slate-600 hover:bg-slate-100 hover:text-navy-950"
          }`}
        >
          <Building2 className="w-4 h-4" />
          <span>Başvurular</span>
          <span
            className={`px-2 py-0.5 rounded-full text-xs font-bold ${
              pendingSuppliers + pendingB2b > 0
                ? activeMainTab === "applications"
                  ? "bg-orange-500 text-white"
                  : "bg-orange-100 text-orange-700"
                : activeMainTab === "applications"
                ? "bg-white/20 text-white"
                : "bg-slate-100 text-slate-600"
            }`}
          >
            {pendingSuppliers + pendingB2b}
          </span>
        </button>
      </div>

      {/* Panel: Ek Hizmetler */}
      <div
        role="tabpanel"
        id="admin-tabpanel-services"
        aria-labelledby="admin-tab-services"
        hidden={activeMainTab !== "services"}
        className="space-y-8"
      >
      {/* Section 1: High-Margin Feature Flags */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-navy-950">
              Ek Hizmetler
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Açıp kapattığınız hizmetler siteye hemen yansır.
            </p>
          </div>
          {userRole && !isAdmin && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Ayar değişikliği için ADMIN yetkisi gerekir</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveSettings} className="p-6 space-y-6">
          {loadingSettings ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              <span>Sistem ayarları yükleniyor...</span>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Card 1: Core Exchange */}
              <div
                className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                  settings.enableCoreExchange
                    ? "border-emerald-200 bg-emerald-50/30"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                      <Repeat className="w-5 h-5 text-orange-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          settings.enableCoreExchange
                            ? "text-emerald-700"
                            : "text-slate-500"
                        }`}
                      >
                        {settings.enableCoreExchange ? "Aktif" : "Pasif"}
                      </span>
                      <ToggleSwitch
                        checked={settings.enableCoreExchange}
                        onChange={(val) =>
                          setSettings((s) => ({ ...s, enableCoreExchange: val }))
                        }
                        label="Eski Beyin İadesi Modülü"
                      />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">
                      Eski Beyin İadesi (Core Exchange / Depozito)
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Müşteri arızalı eski beynini gönderdiğinde iade/indirim uygulanan döngüsel stok ve revizyon modeli.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Depozito / İade Tutarı (₺)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={settings.coreDepositAmount}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        coreDepositAmount: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Card 2: VIN Programming */}
              <div
                className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                  settings.enableVinProgramming
                    ? "border-emerald-200 bg-emerald-50/30"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                      <Cpu className="w-5 h-5 text-orange-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          settings.enableVinProgramming
                            ? "text-emerald-700"
                            : "text-slate-500"
                        }`}
                      >
                        {settings.enableVinProgramming ? "Aktif" : "Pasif"}
                      </span>
                      <ToggleSwitch
                        checked={settings.enableVinProgramming}
                        onChange={(val) =>
                          setSettings((s) => ({ ...s, enableVinProgramming: val }))
                        }
                        label="Şaseye Göre Programlama Modülü"
                      />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">
                      Şaseye Göre Programlama / Klonlama (Tak-Çalıştır)
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Sipariş öncesi immobilizer / VIN yazılımı klonlanarak tak-çalıştır teslimat ek hizmeti.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Programlama Ek Ücreti (₺)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={settings.vinProgrammingFee}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        vinProgrammingFee: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              {/* Card 3: B2B Dealers */}
              <div
                className={`rounded-2xl border p-5 transition-colors flex flex-col justify-between gap-4 ${
                  settings.enableB2bDealers
                    ? "border-emerald-200 bg-emerald-50/30"
                    : "border-slate-200 bg-slate-50/60"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                      <Wrench className="w-5 h-5 text-orange-400" />
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`text-xs font-semibold ${
                          settings.enableB2bDealers
                            ? "text-emerald-700"
                            : "text-slate-500"
                        }`}
                      >
                        {settings.enableB2bDealers ? "Aktif" : "Pasif"}
                      </span>
                      <ToggleSwitch
                        checked={settings.enableB2bDealers}
                        onChange={(val) =>
                          setSettings((s) => ({ ...s, enableB2bDealers: val }))
                        }
                        label="B2B Bayi ve Cari Modülü"
                      />
                    </div>
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">
                      Özel Servisler İçin B2B Bayi &amp; Cari Modülü
                    </h3>
                    <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                      Oto elektrikçiler ve özel servisler için B2B bayi başvurusu ve sabit iskonto programı.
                    </p>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200/80">
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    B2B Bayi İskonto Oranı (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={settings.b2bDiscountPercent}
                    onChange={(e) =>
                      setSettings((s) => ({
                        ...s,
                        b2bDiscountPercent: Number(e.target.value),
                      }))
                    }
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>
            </div>
          )}

          {settingsFeedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium border ${
                settingsFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {settingsFeedback.text}
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={loadingSettings || savingSettings}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold shadow-sm transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 cursor-pointer"
            >
              {savingSettings ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingSettings ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
            </button>
          </div>
        </form>
      </section>

      {/* Presentation & Strategy Docs */}
      <details className="space-y-3">
        <summary className="cursor-pointer text-sm font-bold text-navy-950">
          Sunumlar ve strateji dokümanları
        </summary>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5">
          <a
            href="/sunum"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl bg-navy-950 text-white p-6 border border-white/10 shadow-sm hover:border-orange-500/60 transition-[border-color,box-shadow] duration-150 flex items-start justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400">
                <Presentation className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold group-hover:text-orange-400 transition-colors">
                Proje &amp; İş Modeli Sunumu
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                OtoBeyinPazari merkezi tedarik mimarisi, Güvence Hesabı, Test Lab doğrulama süreci ve kâr simülatörü.
              </p>
            </div>
            <ExternalLink className="w-5 h-5 text-slate-400 group-hover:text-orange-400 shrink-0 mt-1" />
          </a>

          <a
            href="/sunum-global"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl bg-navy-900 text-white p-6 border border-white/10 shadow-sm hover:border-orange-500/60 transition-[border-color,box-shadow] duration-150 flex items-start justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-orange-500/20 border border-orange-500/30 flex items-center justify-center text-orange-400">
                <Globe2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold group-hover:text-orange-400 transition-colors">
                Global Rakipler &amp; Artı/Eksi Analizi
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                ACtronics, ECU Testing, Flagship One, Ovoko ve B-Parts karşılaştırması ile SWOT strateji raporu.
              </p>
            </div>
            <ExternalLink className="w-5 h-5 text-slate-400 group-hover:text-orange-400 shrink-0 mt-1" />
          </a>

          <a
            href="/sunum-yatirim"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl bg-gradient-to-br from-navy-950 to-navy-800 text-white p-6 border border-orange-500/30 shadow-sm hover:border-orange-400 transition-[border-color,box-shadow] duration-150 flex items-start justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-400">
                <Presentation className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold group-hover:text-orange-400 transition-colors">
                Cihaz Listesi &amp; Yatırım (ROI) Sunumu
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Test merkezi cihazları (AutoTuner, Flex, MST-9000+, Autel), 3 kademeli kurulum bütçesi ve geri dönüş hesaplayıcısı.
              </p>
            </div>
            <ExternalLink className="w-5 h-5 text-slate-400 group-hover:text-orange-400 shrink-0 mt-1" />
          </a>

          <a
            href="/sunum-strateji"
            target="_blank"
            rel="noopener noreferrer"
            className="group rounded-2xl bg-gradient-to-br from-emerald-950 to-navy-950 text-white p-6 border border-emerald-400/30 shadow-sm hover:border-emerald-400 transition-[border-color,box-shadow] duration-150 flex items-start justify-between gap-4"
          >
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center text-emerald-300">
                <Globe2 className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold group-hover:text-emerald-300 transition-colors">
                Bağımsız Stratejik Değerlendirme
              </h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Türkiye fizibilitesi, Aksaray Merkez &amp; Caner Doğan liderliği, başarı/risk otopsisi ve Google SEO / Reklam yol haritası.
              </p>
            </div>
            <ExternalLink className="w-5 h-5 text-slate-400 group-hover:text-emerald-300 shrink-0 mt-1" />
          </a>
        </div>
      </details>
      </div>

      {/* Panel: Entegrasyonlar */}
      <div
        role="tabpanel"
        id="admin-tabpanel-integrations"
        aria-labelledby="admin-tab-integrations"
        hidden={activeMainTab !== "integrations"}
      >
      {/* Section 2: Integrations */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-navy-950">Entegrasyonlar</h2>
            <p className="text-xs text-slate-600 mt-0.5">
              SMS, WhatsApp, kargo ve VIN servis bağlantılarını yönetin.
            </p>
          </div>
          {userRole && !isAdmin && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Ayar değişikliği için ADMIN yetkisi gerekir</span>
            </div>
          )}
        </div>

        <form onSubmit={handleSaveIntegrations} className="p-6 space-y-6">
          {loadingSettings ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              <span>Entegrasyon ayarları yükleniyor...</span>
            </div>
          ) : (
            <>
              {/* Integration Sub Tabs */}
              <div
                role="tablist"
                aria-label="Entegrasyon sekmeleri"
                className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-200 bg-slate-50/70 p-1.5"
                onKeyDown={(e) =>
                  handleTabKeyDown(
                    e,
                    INTEGRATION_TABS,
                    activeIntegrationTab,
                    setActiveIntegrationTab,
                    "integration-tab-"
                  )
                }
              >
                {INTEGRATION_TABS.map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    role="tab"
                    id={`integration-tab-${tab}`}
                    aria-selected={activeIntegrationTab === tab}
                    aria-controls={`integration-tabpanel-${tab}`}
                    tabIndex={activeIntegrationTab === tab ? 0 : -1}
                    onClick={() => setActiveIntegrationTab(tab)}
                    className={`px-4 py-2 rounded-xl text-sm font-semibold cursor-pointer ${
                      activeIntegrationTab === tab
                        ? "bg-navy-950 text-white"
                        : "text-slate-600 hover:bg-white hover:text-navy-950"
                    }`}
                  >
                    {INTEGRATION_TAB_LABELS[tab]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 gap-5">
              {/* SMS */}
              <div
                role="tabpanel"
                id="integration-tabpanel-sms"
                aria-labelledby="integration-tab-sms"
                hidden={activeIntegrationTab !== "sms"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <MessageSquare className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">SMS</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Netgsm üzerinden bilgilendirme SMS&apos;i gönderimi.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="int-sms-provider"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Sağlayıcı
                    </label>
                    <select
                      id="int-sms-provider"
                      value={integrations.smsProvider}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, smsProvider: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="sandbox">Sandbox (log)</option>
                      <option value="netgsm">Netgsm</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="int-netgsm-usercode"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Netgsm kullanıcı kodu
                    </label>
                    <input
                      id="int-netgsm-usercode"
                      type="text"
                      value={integrations.netgsmUserCode}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, netgsmUserCode: e.target.value }))
                      }
                      maxLength={200}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <SecretField
                    id="int-netgsm-password"
                    label="Netgsm şifresi"
                    value={integrations.netgsmPassword}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, netgsmPassword: val }))
                    }
                    maxLength={500}
                  />
                  <div>
                    <label
                      htmlFor="int-netgsm-header"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Mesaj başlığı (header)
                    </label>
                    <input
                      id="int-netgsm-header"
                      type="text"
                      value={integrations.netgsmHeader}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, netgsmHeader: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="ORNEKFIRMA"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>
              </div>

              {/* WhatsApp */}
              <div
                role="tabpanel"
                id="integration-tabpanel-whatsapp"
                aria-labelledby="integration-tab-whatsapp"
                hidden={activeIntegrationTab !== "whatsapp"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <MessageCircle className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">WhatsApp</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      WhatsApp bildirim API bağlantısı.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="int-whatsapp-url"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      API URL
                    </label>
                    <input
                      id="int-whatsapp-url"
                      type="url"
                      value={integrations.whatsappApiUrl}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, whatsappApiUrl: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="https://api.example.com/send"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <SecretField
                    id="int-whatsapp-token"
                    label="API token"
                    value={integrations.whatsappApiToken}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, whatsappApiToken: val }))
                    }
                    maxLength={500}
                  />
                </div>
              </div>

              {/* Cargo */}
              <div
                role="tabpanel"
                id="integration-tabpanel-cargo"
                aria-labelledby="integration-tab-cargo"
                hidden={activeIntegrationTab !== "cargo"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <Truck className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">Kargo</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Kargo firması API bağlantısı.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="int-cargo-provider"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Sağlayıcı
                    </label>
                    <input
                      id="int-cargo-provider"
                      type="text"
                      value={integrations.cargoProvider}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, cargoProvider: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="sandbox, aras, yk, surat..."
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <SecretField
                    id="int-cargo-key"
                    label="API key"
                    value={integrations.cargoApiKey}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, cargoApiKey: val }))
                    }
                    maxLength={500}
                  />
                  <SecretField
                    id="int-cargo-secret"
                    label="API secret"
                    value={integrations.cargoApiSecret}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, cargoApiSecret: val }))
                    }
                    maxLength={500}
                  />
                </div>
              </div>

              {/* OEM & VIN */}
              <div
                role="tabpanel"
                id="integration-tabpanel-vin"
                aria-labelledby="integration-tab-vin"
                hidden={activeIntegrationTab !== "vin"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <ScanLine className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="font-bold text-base text-navy-950">OEM &amp; Şase (VIN) API</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      VIN sorgulama ve OEM parça eşleştirme servisi.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="int-vin-url"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      API URL
                    </label>
                    <input
                      id="int-vin-url"
                      type="url"
                      value={integrations.vinApiUrl}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, vinApiUrl: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="https://vpic.nhtsa.dot.gov/api/vehicles"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <SecretField
                    id="int-vin-key"
                    label="API anahtarı"
                    value={integrations.vinApiKey}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, vinApiKey: val }))
                    }
                    maxLength={500}
                  />
                </div>
              </div>
              </div>
            </>
          )}

          {integrationsFeedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium border ${
                integrationsFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {integrationsFeedback.text}
            </div>
          )}

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={loadingSettings || savingIntegrations || (userRole !== null && !isAdmin)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold shadow-sm transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 cursor-pointer"
            >
              {savingIntegrations ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>{savingIntegrations ? "Kaydediliyor..." : "Entegrasyonları Kaydet"}</span>
            </button>
          </div>
        </form>
      </section>
      </div>

      {/* Panel: Başvurular */}
      <div
        role="tabpanel"
        id="admin-tabpanel-applications"
        aria-labelledby="admin-tab-applications"
        hidden={activeMainTab !== "applications"}
      >
      {/* Section 4: Supplier & B2B Applications */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/70">
          <div>
            <h2 className="text-lg font-bold text-navy-950">
              Başvurular
            </h2>
          </div>
          <button
            type="button"
            onClick={loadApplications}
            disabled={loadingApps}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-navy-950 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingApps ? "animate-spin" : ""}`} />
            <span>Listeyi Yenile</span>
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-4 border-b border-slate-200 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab("supplier")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "supplier"
                ? "border-orange-500 text-navy-950"
                : "border-transparent text-slate-500 hover:text-navy-950"
            }`}
          >
            <Building2 className="w-4 h-4" />
            <span>Tedarikçi Başvuruları</span>
            <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">
              {supplierApps.length}
            </span>
            {pendingSuppliers > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-orange-100 text-orange-700">
                {pendingSuppliers} Yeni
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("b2b")}
            className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors cursor-pointer ${
              activeTab === "b2b"
                ? "border-orange-500 text-navy-950"
                : "border-transparent text-slate-500 hover:text-navy-950"
            }`}
          >
            <FileSpreadsheet className="w-4 h-4" />
            <span>B2B Servis Başvuruları</span>
            <span className="px-2 py-0.5 rounded-full text-xs bg-slate-100 text-slate-700">
              {b2bApps.length}
            </span>
            {pendingB2b > 0 && (
              <span className="px-2 py-0.5 rounded-full text-xs bg-orange-100 text-orange-700">
                {pendingB2b} Yeni
              </span>
            )}
          </button>
        </div>

        <div className="p-6 space-y-4">
          {appsFeedback && (
            <div
              className={`rounded-xl px-4 py-3 text-sm font-medium border ${
                appsFeedback.type === "success"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-rose-50 border-rose-200 text-rose-800"
              }`}
            >
              {appsFeedback.text}
            </div>
          )}

          {loadingApps ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              <span>Başvurular yükleniyor...</span>
            </div>
          ) : activeTab === "supplier" ? (
            supplierApps.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Henüz tedarikçi başvurusu bulunmuyor.
              </div>
            ) : (
              <div className="space-y-4">
                {supplierApps.map((app) => {
                  const busy = busyAppKey === `supplier:${app.id}`;
                  return (
                    <div
                      key={app.id}
                      className="rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-slate-300 transition-colors"
                    >
                      <div className="space-y-2 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <h3 className="font-bold text-base text-navy-950">
                            {app.companyName}
                          </h3>
                          <StatusBadge status={app.status} />
                          <span className="text-xs text-slate-500">
                            {formatDateTR(app.createdAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                          <span className="font-medium text-navy-900">
                            Yetkili: {app.contactName}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Phone className="w-3.5 h-3.5 text-slate-400" />
                            {app.phone}
                          </span>
                          {app.email && (
                            <span className="inline-flex items-center gap-1">
                              <Mail className="w-3.5 h-3.5 text-slate-400" />
                              {app.email}
                            </span>
                          )}
                          <span className="inline-flex items-center gap-1">
                            <MapPin className="w-3.5 h-3.5 text-slate-400" />
                            {app.city}
                            {app.district ? ` / ${app.district}` : ""}
                          </span>
                          {app.monthlyStock && (
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                              Aylık Stok: {app.monthlyStock}
                            </span>
                          )}
                        </div>

                        {app.vehicleTypes.length > 0 && (
                          <p className="text-xs text-slate-600">
                            Araç tipi:{" "}
                            <span className="font-semibold text-navy-900">{app.vehicleTypes.join(", ")}</span>
                          </p>
                        )}

                        {app.specialtyBrands.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-1">
                            {app.specialtyBrands.map((b) => (
                              <span
                                key={b}
                                className="px-2 py-0.5 rounded-md bg-navy-950/5 text-navy-900 text-[11px] font-semibold"
                              >
                                {b}
                              </span>
                            ))}
                          </div>
                        )}

                        {app.note && (
                          <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                            {app.note}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={busy || app.status === "APPROVED"}
                          onClick={() =>
                            handleUpdateApplicationStatus("supplier", app.id, "APPROVED")
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Onayla</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || app.status === "REJECTED"}
                          onClick={() =>
                            handleUpdateApplicationStatus("supplier", app.id, "REJECTED")
                          }
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                          <span>Reddet</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          ) : b2bApps.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Henüz B2B servis başvurusu bulunmuyor.
            </div>
          ) : (
            <div className="space-y-4">
              {b2bApps.map((app) => {
                const busy = busyAppKey === `b2b:${app.id}`;
                return (
                  <div
                    key={app.id}
                    className="rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-bold text-base text-navy-950">
                          {app.serviceName}
                        </h3>
                        <StatusBadge status={app.status} />
                        <span className="text-xs text-slate-500">
                          {formatDateTR(app.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                        <span className="font-medium text-navy-900">
                          Yetkili: {app.contactName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {app.phone}
                        </span>
                        {app.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {app.email}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {app.city}
                        </span>
                        {app.taxNumber && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                            VKN: {app.taxNumber}
                          </span>
                        )}
                        {app.monthlyVolume && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                            Aylık Hacim: {app.monthlyVolume}
                          </span>
                        )}
                      </div>

                      {app.specialtyBrands.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {app.specialtyBrands.map((b) => (
                            <span
                              key={b}
                              className="px-2 py-0.5 rounded-md bg-navy-950/5 text-navy-900 text-[11px] font-semibold"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy || app.status === "APPROVED"}
                        onClick={() =>
                          handleUpdateApplicationStatus("b2b", app.id, "APPROVED")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Onayla</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || app.status === "REJECTED"}
                        onClick={() =>
                          handleUpdateApplicationStatus("b2b", app.id, "REJECTED")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reddet</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
      </div>
    </div>
  );
}
