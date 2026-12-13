"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Eye,
  EyeOff,
  Loader2,
  MessageCircle,
  MessageSquare,
  Plug,
  Receipt,
  Save,
  ScanLine,
  ShieldAlert,
  Truck,
  TriangleAlert,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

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
  oemProvider: string;
  oemApiUrl: string;
  oemApiKey: string;
  einvoiceProvider: string;
  einvoiceApiUrl: string;
  einvoiceApiKey: string;
  einvoiceSeries: string;
  einvoiceSellerCity: string;
  einvoiceSellerDistrict: string;
  parasutClientId: string;
  parasutClientSecret: string;
  parasutUsername: string;
  parasutPassword: string;
  parasutCompanyId: string;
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
  oemProvider: "local",
  oemApiUrl: "",
  oemApiKey: "",
  einvoiceProvider: "sandbox",
  einvoiceApiUrl: "",
  einvoiceApiKey: "",
  einvoiceSeries: "",
  einvoiceSellerCity: "",
  einvoiceSellerDistrict: "",
  parasutClientId: "",
  parasutClientSecret: "",
  parasutUsername: "",
  parasutPassword: "",
  parasutCompanyId: "",
};

interface SandboxStatus {
  sms: boolean;
  whatsapp: boolean;
}

type SecretKey =
  | "netgsmPassword"
  | "whatsappApiToken"
  | "cargoApiKey"
  | "cargoApiSecret"
  | "vinApiKey"
  | "oemApiKey"
  | "einvoiceApiKey"
  | "parasutClientSecret"
  | "parasutPassword";
type SecretsConfigured = Partial<Record<SecretKey, boolean>>;

const INTEGRATION_TABS = ["sms", "whatsapp", "cargo", "vin", "oem", "einvoice"] as const;
type IntegrationTab = (typeof INTEGRATION_TABS)[number];

const INTEGRATION_TAB_LABELS: Record<IntegrationTab, string> = {
  sms: "SMS",
  whatsapp: "WhatsApp",
  cargo: "Kargo (EWB)",
  vin: "OEM & VIN",
  oem: "Parça Arama (sase.tr)",
  einvoice: "E-Fatura",
};

function TextField({
  id,
  label,
  value,
  onChange,
  hint,
  type = "text",
  maxLength,
  placeholder,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  hint?: string;
  type?: "text" | "url";
  maxLength: number;
  placeholder?: string;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-semibold text-slate-700 mb-1.5">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        maxLength={maxLength}
        placeholder={placeholder}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
      />
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-[11px] text-slate-500">
          {hint}
        </p>
      )}
    </div>
  );
}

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

function SecretField({
  id,
  label,
  value,
  onChange,
  maxLength,
  placeholder,
  configured,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
  maxLength: number;
  placeholder?: string;
  /** Sunucuda kayıtlı (şifreli) bir değer var mı? */
  configured?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  const isMasked = /^•+$/.test(value);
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
          placeholder={configured ? "Kayıtlı — değiştirmek için yeni değer girin" : placeholder}
          onFocus={() => {
            // Maskeyi düzenlemek yerine temiz bir alan aç; boş kalırsa mevcut değer korunur.
            if (isMasked) onChange("");
          }}
          aria-describedby={configured ? `${id}-hint` : undefined}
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
      {configured && (
        <p id={`${id}-hint`} className="mt-1 text-[11px] text-slate-500">
          Şifreli olarak kayıtlı. Boş bırakırsanız mevcut değer korunur.
        </p>
      )}
    </div>
  );
}

export default function AdminSettingsPage() {
  const [integrations, setIntegrations] = useState<IntegrationSettingsState>(DEFAULT_INTEGRATIONS);
  const [loadingSettings, setLoadingSettings] = useState(true);
  const [savingIntegrations, setSavingIntegrations] = useState(false);
  const [integrationsFeedback, setIntegrationsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [userRole, setUserRole] = useState<string | null>(null);
  const [sandbox, setSandbox] = useState<SandboxStatus | null>(null);
  const [secretsConfigured, setSecretsConfigured] = useState<SecretsConfigured>({});

  const applyIntegrationResponse = useCallback((data: unknown) => {
    const d = data as {
      integrations?: IntegrationSettingsState;
      sandbox?: SandboxStatus;
      secretsConfigured?: SecretsConfigured;
    } | null;
    if (d?.integrations) setIntegrations(d.integrations);
    if (d?.sandbox) setSandbox(d.sandbox);
    if (d?.secretsConfigured) setSecretsConfigured(d.secretsConfigured);
  }, []);

  const [activeIntegrationTab, setActiveIntegrationTab] =
    useState<IntegrationTab>("sms");

  const loadSettings = useCallback(async () => {
    setLoadingSettings(true);
    try {
      const [meRes, integrationsRes] = await Promise.all([
        fetch("/api/auth/me", { cache: "no-store" }),
        fetch("/api/admin/integrations", { cache: "no-store" }),
      ]);
      if (integrationsRes.ok) {
        applyIntegrationResponse(await integrationsRes.json());
      }
      if (meRes.ok) {
        const meData = await meRes.json();
        setUserRole(meData?.user?.role ?? null);
      }
    } finally {
      setLoadingSettings(false);
    }
  }, [applyIntegrationResponse]);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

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
      applyIntegrationResponse(data);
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

  const isAdmin = userRole === "ADMIN";
  const einvoiceProvider = integrations.einvoiceProvider;
  const setField = (key: keyof IntegrationSettingsState) => (value: string) =>
    setIntegrations((s) => ({ ...s, [key]: value }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb items={[{ label: "Sistem" }, { label: "Entegrasyonlar" }]} />
      </div>
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Plug className="w-6 h-6 text-orange-500" />
            <span>Entegrasyonlar</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            SMS, WhatsApp, kargo, VIN ve e-fatura servis bağlantılarını yönetin.
          </p>
        </div>
      </div>

      {sandbox && (sandbox.sms || sandbox.whatsapp) && (
        <div
          role="alert"
          className="rounded-2xl border-2 border-amber-400 bg-amber-50 px-5 py-4 flex items-start gap-3"
        >
          <TriangleAlert className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm text-amber-900">
            <p className="font-extrabold tracking-wide">SANDBOX MOD: gerçek mesaj gitmiyor</p>
            <p className="mt-1">
              {sandbox.sms && sandbox.whatsapp
                ? "SMS ve WhatsApp"
                : sandbox.sms
                ? "SMS"
                : "WhatsApp"}{" "}
              bildirimleri sağlayıcı yapılandırılmadığı için müşterilere iletilmiyor; yalnızca
              bildirim kaydına &quot;SANDBOX&quot; olarak işleniyor. Gerçek gönderim için aşağıdan
              {sandbox.sms ? " Netgsm (sağlayıcı: Netgsm, kullanıcı kodu, şifre, başlık)" : ""}
              {sandbox.sms && sandbox.whatsapp ? " ve" : ""}
              {sandbox.whatsapp ? " WhatsApp API URL + token" : ""} bilgilerini girin.
            </p>
          </div>
        </div>
      )}

      {/* Panel: Entegrasyonlar */}
      <div>
      {/* Section 2: Integrations */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        {userRole && !isAdmin && (
          <div className="px-6 py-3 border-b border-amber-200 bg-amber-50">
            <div className="inline-flex items-center gap-1.5 text-amber-800 text-xs font-medium">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              <span>Ayar değişikliği için ADMIN yetkisi gerekir</span>
            </div>
          </div>
        )}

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
                    <h3 className="text-sm font-bold text-navy-900">SMS</h3>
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
                    configured={secretsConfigured.netgsmPassword}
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
                    <h3 className="text-sm font-bold text-navy-900">WhatsApp</h3>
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
                    configured={secretsConfigured.whatsappApiToken}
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
                    <h3 className="text-sm font-bold text-navy-900">Kargo</h3>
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
                    configured={secretsConfigured.cargoApiKey}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, cargoApiKey: val }))
                    }
                    maxLength={500}
                  />
                  <SecretField
                    id="int-cargo-secret"
                    label="API secret"
                    value={integrations.cargoApiSecret}
                    configured={secretsConfigured.cargoApiSecret}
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
                    <h3 className="text-sm font-bold text-navy-900">OEM &amp; Şase (VIN) API</h3>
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
                    configured={secretsConfigured.vinApiKey}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, vinApiKey: val }))
                    }
                    maxLength={500}
                  />
                </div>
              </div>

              {/* Parça Arama (sase.tr) */}
              <div
                role="tabpanel"
                id="integration-tabpanel-oem"
                aria-labelledby="integration-tab-oem"
                hidden={activeIntegrationTab !== "oem"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <ScanLine className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-navy-900">OEM &amp; Parça Adı Arama Sağlayıcısı</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Seçilen sağlayıcı önceliklidir; ulaşılamazsa yerel katalog kullanılır.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label
                      htmlFor="int-oem-provider"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Sağlayıcı
                    </label>
                    <select
                      id="int-oem-provider"
                      value={integrations.oemProvider}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, oemProvider: e.target.value }))
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="local">Yerel katalog (varsayılan)</option>
                      <option value="sase">sase.tr</option>
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="int-oem-url"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      API URL
                    </label>
                    <input
                      id="int-oem-url"
                      type="url"
                      value={integrations.oemApiUrl}
                      onChange={(e) =>
                        setIntegrations((s) => ({ ...s, oemApiUrl: e.target.value }))
                      }
                      maxLength={200}
                      placeholder="https://"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <SecretField
                    id="int-oem-key"
                    label="API anahtarı"
                    value={integrations.oemApiKey}
                    configured={secretsConfigured.oemApiKey}
                    onChange={(val) =>
                      setIntegrations((s) => ({ ...s, oemApiKey: val }))
                    }
                    maxLength={500}
                  />
                </div>
                <p className="text-[11px] text-slate-500">
                  sase.tr API dokümanı alınana kadar sağlayıcı seçilse bile arama otomatik olarak yerel kataloğa düşer.
                </p>
              </div>

              {/* E-Fatura */}
              <div
                role="tabpanel"
                id="integration-tabpanel-einvoice"
                aria-labelledby="integration-tab-einvoice"
                hidden={activeIntegrationTab !== "einvoice"}
                className="rounded-2xl border border-slate-200 p-5 space-y-4"
              >
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <Receipt className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-navy-900">E-Fatura</h3>
                    <p className="text-xs text-slate-600 mt-0.5">
                      e-Fatura / e-Arşiv entegratörü (Nilvera veya Paraşüt). Satıcı unvanı ve VKN Firma
                      Bilgileri ekranından alınır.
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="int-einvoice-provider"
                      className="block text-xs font-semibold text-slate-700 mb-1.5"
                    >
                      Sağlayıcı
                    </label>
                    <select
                      id="int-einvoice-provider"
                      value={einvoiceProvider}
                      onChange={(e) => setField("einvoiceProvider")(e.target.value)}
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      <option value="sandbox">Sandbox (taslak)</option>
                      <option value="nilvera">Nilvera</option>
                      <option value="parasut">Paraşüt</option>
                      {!["sandbox", "nilvera", "parasut"].includes(einvoiceProvider) && (
                        <option value={einvoiceProvider}>{einvoiceProvider} (genel REST)</option>
                      )}
                    </select>
                  </div>
                  {einvoiceProvider === "sandbox" ? (
                    <p className="sm:col-span-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-900">
                      Taslak modu: faturalar kaydedilir ancak GİB&apos;e iletilmez.
                    </p>
                  ) : (
                    <>
                      {einvoiceProvider === "parasut" ? (
                        <>
                          <TextField
                            id="int-parasut-client-id"
                            label="Client ID"
                            value={integrations.parasutClientId}
                            onChange={setField("parasutClientId")}
                            maxLength={200}
                          />
                          <SecretField
                            id="int-parasut-client-secret"
                            label="Client secret"
                            value={integrations.parasutClientSecret}
                            configured={secretsConfigured.parasutClientSecret}
                            onChange={setField("parasutClientSecret")}
                            maxLength={500}
                          />
                          <TextField
                            id="int-parasut-username"
                            label="Kullanıcı adı (e-posta)"
                            value={integrations.parasutUsername}
                            onChange={setField("parasutUsername")}
                            maxLength={200}
                          />
                          <SecretField
                            id="int-parasut-password"
                            label="Şifre"
                            value={integrations.parasutPassword}
                            configured={secretsConfigured.parasutPassword}
                            onChange={setField("parasutPassword")}
                            maxLength={500}
                          />
                          <TextField
                            id="int-parasut-company-id"
                            label="Firma numarası"
                            value={integrations.parasutCompanyId}
                            onChange={setField("parasutCompanyId")}
                            maxLength={100}
                          />
                        </>
                      ) : (
                        <>
                          <SecretField
                            id="int-einvoice-api-key"
                            label="API anahtarı"
                            value={integrations.einvoiceApiKey}
                            configured={secretsConfigured.einvoiceApiKey}
                            onChange={setField("einvoiceApiKey")}
                            maxLength={500}
                          />
                          <TextField
                            id="int-einvoice-seller-city"
                            label="Satıcı ili"
                            value={integrations.einvoiceSellerCity}
                            onChange={setField("einvoiceSellerCity")}
                            maxLength={100}
                            placeholder="İstanbul"
                          />
                          <TextField
                            id="int-einvoice-seller-district"
                            label="Satıcı ilçesi"
                            value={integrations.einvoiceSellerDistrict}
                            onChange={setField("einvoiceSellerDistrict")}
                            maxLength={100}
                            placeholder="Kadıköy"
                          />
                        </>
                      )}
                      <TextField
                        id="int-einvoice-url"
                        label="API adresi"
                        type="url"
                        value={integrations.einvoiceApiUrl}
                        onChange={setField("einvoiceApiUrl")}
                        maxLength={200}
                        placeholder={
                          einvoiceProvider === "parasut"
                            ? "https://api.parasut.com"
                            : "https://api.nilvera.com"
                        }
                        hint={
                          einvoiceProvider === "nilvera"
                            ? "Boş bırakırsanız canlı adres kullanılır. Test: https://apitest.nilvera.com"
                            : "Boş bırakırsanız canlı adres kullanılır."
                        }
                      />
                      <TextField
                        id="int-einvoice-series"
                        label="Fatura serisi"
                        value={integrations.einvoiceSeries}
                        onChange={setField("einvoiceSeries")}
                        maxLength={3}
                        placeholder="OBP"
                        hint="Entegratör panelinde tanımlı 3 karakterlik seri."
                      />
                    </>
                  )}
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

    </div>
  );
}
