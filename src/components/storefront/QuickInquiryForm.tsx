"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Phone,
  Cpu,
  CarFront,
  Sparkles,
  CheckCircle2,
  ArrowRight,
  AlertCircle,
  Loader2,
  User,
  FileText,
  Layers,
  RotateCcw,
  CloudUpload,
  ShieldCheck,
} from "lucide-react";
import { PART_CATEGORIES, formatTRY } from "@/types/domain";
import type { VinDecodeResult } from "@/lib/vin";
import type { SystemSettingsDTO } from "@/lib/settings";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";
import { PwaInstallButton } from "@/components/pwa/PwaInstallButton";
import {
  enqueueInquiry,
  readQueuedNeedingVerification,
  removeQueuedInquiry,
  type InquiryPayload,
  type QueuedInquiry,
} from "@/lib/offline-inquiry-queue";
import { OfflineInquiryFlusher } from "@/components/storefront/OfflineInquiryFlusher";

export interface QuickInquiryFormProps {
  prefillCategory?: string;
  prefillPartCode?: string;
  /** Katalogdan gelince forma otomatik yazılan ürün bilgisi. */
  prefillNote?: string;
  prefillNonce?: number;
  /** Aynı sayfada birden fazla form render edilirken id çakışmasını önler. */
  instanceId?: string;
  /** Sheet içinde gömülü render: tam ekran yükleme yerine kompakt kart. */
  embedded?: boolean;
}

const VALID_CATEGORY_CODES = new Set<string>(PART_CATEGORIES.map((c) => c.code));

function normalizeCategory(value: string | undefined): string {
  return value && VALID_CATEGORY_CODES.has(value) ? value : "ECU";
}

function toFriendlyError(raw: unknown, fallback: string): string {
  if (typeof raw !== "string" || !raw.trim()) return fallback;
  // API'den gelen ham İngilizce doğrulama mesajlarını kullanıcıya göstermeyiz.
  if (/invalid|expected|required|must be|enum|string/i.test(raw)) return fallback;
  return raw;
}

interface CompatiblePartPreview {
  id: string;
  oemCode: string;
  normalizedCode: string;
  category: string;
  brand: string;
  model: string;
  yearRange?: string | null;
  engineCode?: string | null;
  manufacturer: string;
}

interface CreatedInquiryResponse {
  code: string;
  status: string;
  partCode: string | null;
  vin: string | null;
  brand: string | null;
  category: string;
  createdAt: string;
}

/** Çevrimdışı kuyruk da ek hizmet seçimlerini taşır. */
type ServiceInquiryPayload = InquiryPayload & {
  coreExchange: boolean;
  vinProgramming: boolean;
};

export function QuickInquiryForm({
  prefillCategory = "ECU",
  prefillPartCode = "",
  prefillNote = "",
  prefillNonce = 0,
  instanceId = "hizli-talep",
  embedded = false,
}: QuickInquiryFormProps) {
  const [customerPhone, setCustomerPhone] = useState("");
  const [partCode, setPartCode] = useState("");
  const [vin, setVin] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [category, setCategory] = useState(normalizeCategory(prefillCategory));
  const [note, setNote] = useState("");

  const [vinDecoding, setVinDecoding] = useState(false);
  const [vinResult, setVinResult] = useState<VinDecodeResult | null>(null);
  const [compatibleParts, setCompatibleParts] = useState<CompatiblePartPreview[]>([]);
  const [vinError, setVinError] = useState<string | null>(null);

  const [partSuggestions, setPartSuggestions] = useState<CompatiblePartPreview[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState<string | undefined>(undefined);

  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  // İnternet yokken cihazda bekletilen talep (kuyruk) durumu.
  const [queued, setQueued] = useState(false);
  const [createdInquiry, setCreatedInquiry] =
    useState<CreatedInquiryResponse | null>(null);
  // Katalogdan gelen ürün kilidi: parça numarası otomatik dolu, düzenlenemez.
  const [productLocked, setProductLocked] = useState(false);
  const [productSummary, setProductSummary] = useState<string | null>(null);

  // Vitrin hizmet modülleri (eski beyin iadesi / şase programlama).
  const [serviceSettings, setServiceSettings] =
    useState<SystemSettingsDTO | null>(null);
  const [coreExchange, setCoreExchange] = useState(false);
  const [vinProgramming, setVinProgramming] = useState(false);
  const [kvkkAccepted, setKvkkAccepted] = useState(false);

  // SMS OTP: sunucu doğrulama isterse kod bu telefona gönderilir.
  const [otpSentTo, setOtpSentTo] = useState<string | null>(null);
  const [otpCode, setOtpCode] = useState("");
  const [otpNotice, setOtpNotice] = useState<string | null>(null);
  const [phoneVerification, setPhoneVerification] =
    useState<{ phone: string; id: string } | null>(null);
  // Çevrimdışı kaydedilip SMS doğrulaması bekleyen talep.
  const [queuedNeedsVerify, setQueuedNeedsVerify] = useState<QueuedInquiry | null>(null);

  useEffect(() => {
    const refresh = () => setQueuedNeedsVerify(readQueuedNeedingVerification()[0] ?? null);
    refresh();
    window.addEventListener("obp:inquiry-queue-verify", refresh);
    return () => window.removeEventListener("obp:inquiry-queue-verify", refresh);
  }, []);

  function resumeQueuedInquiry(item: QueuedInquiry) {
    const p = item.payload;
    setCustomerPhone(p.customerPhone);
    setCustomerName(p.customerName ?? "");
    setPartCode(p.partCode ?? "");
    setVin(p.vin ?? "");
    setCategory(normalizeCategory(p.category));
    setNote(p.note ?? "");
    removeQueuedInquiry(item.id);
    setQueuedNeedsVerify(readQueuedNeedingVerification()[0] ?? null);
    setOtpNotice("Kayıtlı talebiniz forma aktarıldı. Göndermek için telefonunuzu SMS koduyla doğrulayın.");
  }

  async function requestOtp(phone: string): Promise<boolean> {
    const res = await fetch("/api/inquiries/verify/start", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      setSubmitError(data.error || "Doğrulama kodu gönderilemedi. Lütfen tekrar deneyiniz.");
      return false;
    }
    setOtpSentTo(phone);
    setOtpCode("");
    setOtpNotice(`${phone} numarasına 6 haneli doğrulama kodu gönderdik.`);
    return true;
  }

  async function confirmOtp(phone: string): Promise<string | null> {
    const res = await fetch("/api/inquiries/verify/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ phone, code: otpCode }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || typeof data.verificationId !== "string") {
      setSubmitError(data.error || "Doğrulama kodu onaylanamadı.");
      return null;
    }
    setPhoneVerification({ phone, id: data.verificationId });
    setOtpSentTo(null);
    setOtpNotice(null);
    return data.verificationId;
  }

  useEffect(() => {
    let cancelled = false;
    async function loadServiceSettings() {
      try {
        const res = await fetch("/api/settings/public", { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        if (!cancelled) setServiceSettings(data.settings ?? null);
      } catch {
        // Ayarlar gelmezse ek hizmet seçenekleri gizli kalır.
      }
    }
    void loadServiceSettings();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const query = partCode.trim();
    if (query.length < 2 || !showSuggestions) {
      setPartSuggestions([]);
      setLoadingSuggestions(false);
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setLoadingSuggestions(true);
      try {
        const res = await fetch(
          `/api/catalog?q=${encodeURIComponent(query)}`,
          { signal: controller.signal }
        );
        if (!res.ok) return;
        const data = await res.json();
        const items = Array.isArray(data.items)
          ? (data.items as CompatiblePartPreview[]).slice(0, 8)
          : [];
        setPartSuggestions(items);
      } catch {
        // ignore abort or transient error
      } finally {
        setLoadingSuggestions(false);
      }
    }, 200);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [partCode, showSuggestions]);

  useEffect(() => {
    if (prefillCategory && prefillCategory !== "ALL") {
      setCategory(normalizeCategory(prefillCategory));
    }
  }, [prefillCategory, prefillNonce]);

  // Katalog adasından gelen ürün seçimi (ayrı client island).
  useEffect(() => {
    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<{
        category?: string;
        partCode?: string;
        note?: string;
      }>).detail;
      if (!detail?.partCode) return;
      setPartCode(detail.partCode);
      if (detail.category) setCategory(normalizeCategory(detail.category));
      if (detail.note) setNote(detail.note);
      setProductSummary(detail.note ?? detail.partCode ?? null);
      setProductLocked(true);
      setCreatedInquiry(null);
      setSubmitError(null);
      setShowSuggestions(false);
    }
    window.addEventListener("obp:prefill", onPrefill);
    return () => window.removeEventListener("obp:prefill", onPrefill);
  }, []);

  useEffect(() => {
    if (prefillNonce > 0 && prefillPartCode) {
      setPartCode(prefillPartCode);
      // Katalogdan gelince ürün bilgisi nota yazılır; vatandaş yalnızca
      // telefonunu (ve isteğe bağlı adını) girer.
      if (prefillNote) {
        setNote(prefillNote);
        setProductSummary(prefillNote);
      }
      setProductLocked(Boolean(prefillNote));
      setCreatedInquiry(null);
      setSubmitError(null);
      setShowSuggestions(false);
    }
  }, [prefillPartCode, prefillNote, prefillNonce]);

  // Yazılan OEM kodu kendi stoğumuzda var mı? (fiyat gösterilmez)
  const [stockStatus, setStockStatus] = useState<"idle" | "inStock" | "notInStock">("idle");
  useEffect(() => {
    const code = partCode.replace(/[^a-z0-9]/gi, "");
    setStockStatus("idle");
    if (code.length < 5 || !/\d/.test(code)) return;

    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      try {
        const res = await fetch(`/api/stock/check?code=${encodeURIComponent(code)}`, {
          signal: controller.signal,
        });
        if (!res.ok) return;
        const data = await res.json();
        setStockStatus(data.inStock ? "inStock" : "notInStock");
      } catch {
        // iptal veya geçici hata: durum gösterilmez
      }
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [partCode]);

  // Ayarlarda aktif ve "formda sor" işaretliyse seçenek gösterilir.
  const showCoreExchange = Boolean(
    serviceSettings?.enableCoreExchange && serviceSettings.coreExchangeAskInInquiry
  );
  const showVinProgramming = Boolean(
    serviceSettings?.enableVinProgramming &&
      serviceSettings.vinProgrammingAskInInquiry
  );

  async function handleDecodeVin(targetVin?: string) {
    const cleanVin = (targetVin ?? vin).trim().toUpperCase().replace(/\s+/g, "");
    setVinError(null);
    setVinResult(null);
    setCompatibleParts([]);

    if (!cleanVin) {
      setVinError("Lütfen önce 17 haneli şase numaranızı (VIN) yazın.");
      return;
    }

    setVinDecoding(true);
    try {
      const res = await fetch("/api/vin/decode", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ vin: cleanVin }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        setVinError(data.error || "Şase numarası doğrulanamadı.");
        return;
      }
      setVin(data.vin);
      setVinResult(data);
      setCompatibleParts(
        Array.isArray(data.compatibleParts) ? data.compatibleParts : []
      );
    } catch {
      setVinError("Şase çözümleme sırasında bağlantı hatası oluştu.");
    } finally {
      setVinDecoding(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    window.dispatchEvent(
      new CustomEvent("obp:inquiry-start", {
        detail: { partCode: partCode.trim() || undefined },
      })
    );
    setSubmitError(null);

    if (!kvkkAccepted) {
      setSubmitError("Devam etmek için KVKK aydınlatma metnini okuduğunuzu onaylayınız.");
      return;
    }

    if (!customerPhone.trim() || customerPhone.replace(/\D/g, "").length < 10) {
      setSubmitError(
        "Lütfen geçerli bir cep telefonu numarası giriniz (ör. 0532 123 45 67)."
      );
      return;
    }

    if (!partCode.trim() && !vin.trim()) {
      setSubmitError(
        "Parça / Beyin numarası veya 17 haneli şase numarası (VIN) alanlarından en az birini doldurunuz."
      );
      return;
    }

    const payload: ServiceInquiryPayload = {
      customerPhone: customerPhone.trim(),
      customerName: customerName.trim() || undefined,
      partCode: partCode.trim() || undefined,
      vin: vin.trim() || undefined,
      // Geçersiz kategori asla gönderilmez (ör. "ALL" URL parametresi).
      category: normalizeCategory(category),
      brand: vinResult?.brand || selectedBrand || undefined,
      note: note.trim() || undefined,
      coreExchange: Boolean(
        serviceSettings?.enableCoreExchange &&
          serviceSettings.coreExchangeAskInInquiry &&
          coreExchange
      ),
      vinProgramming: Boolean(
        serviceSettings?.enableVinProgramming &&
          serviceSettings.vinProgrammingAskInInquiry &&
          vinProgramming
      ),
    };

    // Çevrimdışıyken isteği hiç denemeden kuyruğa al.
    if (!navigator.onLine) {
      enqueueInquiry(payload);
      setQueued(true);
      return;
    }

    // Kod gönderildiyse önce 6 haneli kod istenir.
    if (
      otpSentTo === payload.customerPhone &&
      phoneVerification?.phone !== payload.customerPhone &&
      otpCode.replace(/\D/g, "").length !== 6
    ) {
      setSubmitError("Lütfen SMS ile gelen 6 haneli doğrulama kodunu giriniz.");
      return;
    }

    setSubmitting(true);
    try {
      let phoneVerificationId =
        phoneVerification?.phone === payload.customerPhone ? phoneVerification.id : undefined;
      if (!phoneVerificationId && otpSentTo === payload.customerPhone) {
        phoneVerificationId = (await confirmOtp(payload.customerPhone)) ?? undefined;
        if (!phoneVerificationId) return;
      }

      const res = await fetch("/api/inquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        // Doğrulama kimliği kuyruğa yazılmaz (30 dk geçerli); yalnızca bu istekte gider.
        body: JSON.stringify({ ...payload, phoneVerificationId }),
      });

      const data = await res.json();
      if (res.status === 403 && data.code === "PHONE_VERIFICATION_REQUIRED") {
        setPhoneVerification(null);
        await requestOtp(payload.customerPhone);
        return;
      }
      if (!res.ok) {
        setSubmitError(
          toFriendlyError(
            data.error,
            "Talebiniz oluşturulamadı. Lütfen bilgilerinizi kontrol edip tekrar deneyiniz."
          )
        );
        return;
      }

      setCreatedInquiry(data.inquiry);
      try {
        // Takip sayfası detayları telefon son 4 hanesiyle açar; bu sekmede tekrar sorulmasın.
        const digits = payload.customerPhone.replace(/\D/g, "");
        window.sessionStorage.setItem(`obp_track_p4_${data.inquiry.code}`, digits.slice(-4));
      } catch {
        // depolama yoksa takip sayfası son 4 haneyi sorar
      }
      window.dispatchEvent(
        new CustomEvent("obp:inquiry-created", {
          detail: { partCode: partCode.trim() || undefined },
        })
      );
    } catch {
      // Ağ hatası: talebi kaybetme, cihazdaki kuyruğa al.
      enqueueInquiry(payload);
      setQueued(true);
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setCreatedInquiry(null);
    setQueued(false);
    setPartCode("");
    setVin("");
    setNote("");
    setProductLocked(false);
    setProductSummary(null);
    setVinResult(null);
    setCompatibleParts([]);
    setVinError(null);
    setSubmitError(null);
    setCoreExchange(false);
    setVinProgramming(false);
  }

  if (submitting) {
    if (embedded) {
      return (
        <div
          id={instanceId}
          className={
            embedded
              ? "bg-transparent"
              : "bg-white rounded-2xl border border-slate-200 shadow-sm"
          }
        >
          <div
            role="status"
            aria-live="polite"
            className="min-h-[16rem] flex flex-col items-center justify-center gap-3 p-6 text-center"
          >
            <Loader2 className="w-7 h-7 text-orange-500 animate-spin" />
            <p className="text-sm font-semibold text-navy-900">
              Talebiniz oluşturuluyor…
            </p>
          </div>
          <OfflineInquiryFlusher />
        </div>
      );
    }
    return (
      <>
        <BrandLoadingScreen
          title="Talebiniz Oluşturuluyor"
          subtitle="Stok ve tedarik ağımızla eşleştiriliyor..."
          badge="OTOBEYİNPAZARI AKILLI TEDARİK AĞI"
        />
        <OfflineInquiryFlusher />
      </>
    );
  }

  if (queued) {
    return (
      <div
        id={instanceId}
        className={
          embedded
            ? "rounded-2xl border border-orange-300 bg-orange-50/50 p-4"
            : "bg-white rounded-2xl border-2 border-orange-400 shadow-lg p-6 sm:p-8"
        }
      >
        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-orange-100 text-orange-600 flex items-center justify-center shrink-0">
            <CloudUpload className="w-7 h-7" />
          </div>
          <div className="flex-1 space-y-3">
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-orange-50 text-orange-700 text-xs font-bold border border-orange-200">
              ÇEVRİMDIŞI KAYDEDİLDİ
            </span>

            <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
              Talebiniz cihazda kaydedildi
            </h3>

            <p className="text-sm text-slate-600 leading-relaxed">
              İnternet bağlantınız geri geldiğinde otomatik olarak
              gönderilecek. Telefon doğrulaması gerekirse size SMS kodu
              soracağız.
            </p>

            <div className="flex flex-wrap gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200/80">
              <span>
                Telefon:{" "}
                <strong className="font-mono text-navy-900">
                  {customerPhone.trim()}
                </strong>
              </span>
              {partCode.trim() && (
                <span>
                  • Parça Kodu:{" "}
                  <strong className="font-mono text-navy-900">
                    {partCode.trim()}
                  </strong>
                </span>
              )}
              {vin.trim() && (
                <span>
                  • Şase (VIN):{" "}
                  <strong className="font-mono text-navy-900">
                    {vin.trim()}
                  </strong>
                </span>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Yeni Talep</span>
              </button>
              <PwaInstallButton
                label="Uygulamayı Kur ve Bildirim Al"
                appTitle="OtoBeyinPazari.com"
              />
            </div>
          </div>
        </div>
        <OfflineInquiryFlusher />
      </div>
    );
  }

  if (createdInquiry) {
    return (
      <div
        id={instanceId}
        className={
          embedded
            ? "rounded-2xl border border-emerald-300 bg-emerald-50/50 p-4"
            : "bg-white rounded-2xl border-2 border-emerald-500 shadow-lg p-6 sm:p-8"
        }
      >
        <div className="flex flex-col sm:flex-row items-start gap-4">
          <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-7 h-7" />
          </div>
          <div className="flex-1 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-bold border border-emerald-200">
                TALEP BAŞARIYLA ALINDI
              </span>
              <span className="text-xs text-slate-500 font-medium">
                Takip numaranız SMS ile iletilecek
              </span>
            </div>

            <h3 className="text-xl sm:text-2xl font-bold text-navy-900">
              Takip Kodunuz:{" "}
              <span className="font-mono text-orange-600 bg-orange-50 px-2.5 py-0.5 rounded-lg border border-orange-200">
                {createdInquiry.code}
              </span>
            </h3>

            <p className="text-sm text-slate-600 leading-relaxed">
              Talebiniz ekibimize ulaştı. Test onaylı fiyatı{" "}
              <strong className="text-navy-900">SMS ile</strong> ileteceğiz; durumu
              takip numaranızla izleyebilirsiniz.
            </p>

            <div className="flex flex-wrap gap-2 text-xs text-slate-600 bg-slate-50 rounded-xl p-3 border border-slate-200/80">
              {createdInquiry.partCode && (
                <span>
                  Parça Kodu:{" "}
                  <strong className="font-mono text-navy-900">
                    {createdInquiry.partCode}
                  </strong>
                </span>
              )}
              {createdInquiry.vin && (
                <span>
                  • Şase (VIN):{" "}
                  <strong className="font-mono text-navy-900">
                    {createdInquiry.vin}
                  </strong>
                </span>
              )}
              {createdInquiry.brand && (
                <span>
                  • Marka:{" "}
                  <strong className="text-navy-900">
                    {createdInquiry.brand}
                  </strong>
                </span>
              )}
            </div>

            <div className="pt-2 flex flex-wrap items-center gap-3">
              <Link
                href={`/takip/${createdInquiry.code}`}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-bold shadow-sm transition-colors"
              >
                <span>Canlı Sipariş / Talep Takibine Git</span>
                <ArrowRight className="w-4 h-4 text-orange-400" />
              </Link>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1.5 px-4 py-3 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Yeni Talep Oluştur</span>
              </button>
              <PwaInstallButton
                label="Uygulamayı Kur ve Bildirim Al"
                appTitle="OtoBeyinPazari.com"
              />
            </div>
          </div>
        </div>
        <OfflineInquiryFlusher />
      </div>
    );
  }

  return (
    <div
      id={instanceId}
      className={
        embedded
          ? "bg-transparent"
          : "bg-white rounded-2xl border border-slate-200 shadow-sm"
      }
    >
      <form
        onSubmit={handleSubmit}
        className={embedded ? "space-y-4" : "p-5 sm:p-7 space-y-4"}
      >
        {submitError && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
            <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <span>{submitError}</span>
          </div>
        )}

        {queuedNeedsVerify && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-orange-200 bg-orange-50 p-3.5 text-sm text-slate-700">
            <span>
              Çevrimdışıyken kaydettiğiniz talep (
              <strong className="font-mono">{queuedNeedsVerify.payload.customerPhone}</strong>)
              telefon doğrulaması gerektirdiği için gönderilemedi.
            </span>
            <button
              type="button"
              onClick={() => resumeQueuedInquiry(queuedNeedsVerify)}
              className="min-h-[44px] rounded-lg bg-orange-500 px-3 text-xs font-bold text-white hover:bg-orange-600"
            >
              Forma Aktar ve Doğrula
            </button>
          </div>
        )}

        {/* 1. Seçili Ürün Özeti (katalogdan gelince) */}
        {productSummary && partCode.trim().length > 0 && !createdInquiry && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
            <p>
              <span className="font-bold text-navy-900">
                Fiyat talep edilen ürün:{" "}
              </span>
              {productSummary}
            </p>
            {productLocked && (
              <button
                type="button"
                onClick={() => {
                  setPartCode("");
                  setNote("");
                  setProductLocked(false);
                  setProductSummary(null);
                }}
                className="shrink-0 inline-flex items-center justify-center min-h-[44px] rounded-lg border border-orange-300 px-3 py-2.5 text-[11px] font-bold text-orange-800 transition-colors hover:bg-orange-100"
              >
                Kaldır
              </button>
            )}
          </div>
        )}

        {/* 2. Cep Telefonu + Canlı Önerili Beyin Numarası / Ürün Adı */}
        <div className="grid grid-cols-1 gap-4">
          <div>
            <label
              htmlFor={`${instanceId}-phone`}
              className="block text-xs font-bold text-navy-900 uppercase tracking-wide mb-1.5"
            >
              Cep Telefonu <span className="text-orange-600">*</span>
            </label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${instanceId}-phone`}
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                enterKeyHint="next"
                required
                value={customerPhone}
                onChange={(e) => setCustomerPhone(e.target.value)}
                placeholder="05XX XXX XX XX"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm font-medium text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="relative">
            <label
              htmlFor={`${instanceId}-partcode`}
              className="block text-xs font-bold text-navy-900 uppercase tracking-wide mb-1.5"
            >
              Beyin / Parça Numarası
            </label>
            <div className="relative">
              <Cpu className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${instanceId}-partcode`}
                type="text"
                autoComplete="off"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                enterKeyHint="send"
                value={partCode}
                readOnly={productLocked}
                aria-readonly={productLocked}
                onFocus={() => {
                  if (!productLocked) setShowSuggestions(true);
                }}
                onBlur={() => {
                  window.setTimeout(() => setShowSuggestions(false), 180);
                }}
                onChange={(e) => {
                  setPartCode(e.target.value);
                  setShowSuggestions(true);
                }}
                placeholder="Örn: 0AM927769D"
                className={`w-full pl-10 pr-9 py-3 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm font-mono font-medium text-slate-900 placeholder:font-sans placeholder:text-slate-400 ${
                  productLocked ? "bg-slate-50 cursor-default" : ""
                }`}
              />
              {loadingSuggestions && (
                <Loader2 className="w-4 h-4 text-orange-500 animate-spin absolute right-3 top-1/2 -translate-y-1/2" />
              )}
            </div>

            {/* Live Archive Autocomplete Dropdown */}
            {showSuggestions && partCode.trim().length >= 2 && (
              <div className="absolute left-0 right-0 top-full z-30 mt-1.5 max-h-64 overflow-y-auto overscroll-contain rounded-xl border border-slate-200 bg-white shadow-xl">
                {partSuggestions.length > 0 ? (
                  <div className="divide-y divide-slate-100">
                    <div className="px-3 py-1.5 bg-slate-50 text-[11px] font-bold text-slate-500 flex items-center justify-between">
                      <span>Arşivden Uyumlu Seçenekler ({partSuggestions.length})</span>
                      <span className="text-orange-600">Seçmek için tıklayın</span>
                    </div>
                    {partSuggestions.map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onPointerDown={(e) => {
                          e.preventDefault();
                          setPartCode(item.oemCode);
                          setSelectedBrand(item.brand);
                          if (item.category) setCategory(item.category);
                          setShowSuggestions(false);
                          setSubmitError(null);
                        }}
                        className="w-full text-left px-3.5 py-2.5 hover:bg-orange-50/70 transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-xs font-bold text-navy-900">
                            {item.oemCode}
                          </span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-bold text-slate-700">
                              {item.category}
                            </span>
                          </div>
                        </div>
                        <p className="text-[11.5px] text-slate-600 truncate mt-0.5">
                          <strong className="text-navy-900">{item.brand}</strong>{" "}
                          {item.model} • {item.manufacturer}
                          {item.engineCode ? ` (${item.engineCode})` : ""}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : !loadingSuggestions ? (
                  <div className="px-3.5 py-3 text-xs text-slate-600 bg-orange-50/40">
                    <strong className="text-navy-900 block">
                      Arşivde birebir eşleşme görünmüyor — sorun değil!
                    </strong>
                    Yazdığınız kodla gönderdiğinizde tedarikçilerimizden
                    sorgulayıp SMS ile fiyat döneriz.
                  </div>
                ) : null}
              </div>
            )}
          </div>
        </div>

        <div aria-live="polite">
          {stockStatus === "inStock" && (
            <p className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
              <span>
                <strong>Bu parça stoğumuzda var.</strong> Fiyat almak için telefon
                numaranızı yazıp talep gönderin.
              </span>
            </p>
          )}
          {stockStatus === "notInStock" && (
            <p className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
              <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-orange-500" />
              <span>
                Bu parça şu an stoğumuzda görünmüyor. Talep gönderin, tedarikçilerimize
                soralım.
              </span>
            </p>
          )}
        </div>

        <details className="group rounded-xl border border-slate-200">
          <summary className="cursor-pointer select-none px-4 py-3.5 text-sm font-semibold text-navy-900">
            Şase numarası ile ara veya not ekle
          </summary>
          <div className="space-y-4 border-t border-slate-200 p-4">
        {/* 1. EN ÜSTTE: 17-Char VIN + Live Auto-Decode */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label
              htmlFor={`${instanceId}-vin`}
              className="text-xs font-bold text-navy-900 uppercase tracking-wide flex items-center gap-1.5"
            >
              <CarFront className="w-4 h-4 text-orange-500" />
              <span>Şase numarası (17 hane)</span>
            </label>
            <span className="text-[11px] font-medium text-slate-500">
              {vin.trim().length}/17 karakter
            </span>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id={`${instanceId}-vin`}
              type="text"
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              maxLength={17}
              value={vin}
              onChange={(e) => {
                const next = e.target.value.toUpperCase();
                setVin(next);
                if (vinError) setVinError(null);
                if (vinResult && next.trim() !== vinResult.vin) {
                  setVinResult(null);
                  setCompatibleParts([]);
                }
              }}
              placeholder="Örn: WDF63960313482910 veya WVWZZZ3CZEE104829"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm font-mono uppercase text-slate-900 placeholder:normal-case placeholder:font-sans placeholder:text-slate-400"
            />
            <button
              type="button"
              onClick={() => handleDecodeVin()}
              disabled={vinDecoding}
              className="inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white text-xs sm:text-sm font-bold shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer shrink-0"
            >
              {vinDecoding ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Çözümleniyor...</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Aracı Bul</span>
                </>
              )}
            </button>
          </div>

          {vinError && (
            <p className="text-xs font-medium text-rose-600 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{vinError}</span>
            </p>
          )}

          {vinResult && vinResult.valid && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                    vinResult.source === "nhtsa_live"
                      ? "bg-sky-50 text-sky-800 border-sky-200"
                      : vinResult.source === "external_oem"
                      ? "bg-violet-50 text-violet-800 border-violet-200"
                      : "bg-slate-200/80 text-slate-700 border-slate-300"
                  }`}
                >
                  <Sparkles className="w-3 h-3" />
                  {vinResult.source === "nhtsa_live"
                    ? "Canlı VIN API"
                    : vinResult.source === "external_oem"
                    ? "OEM VIN API"
                    : "Avrupa WMI"}
                </span>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 text-xs font-bold">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {vinResult.brand}
                  {vinResult.model ? ` ${vinResult.model}` : ""}
                  {vinResult.modelYear ? ` • ${vinResult.modelYear}` : ""}
                </span>

                {(vinResult.engineDisplacement || vinResult.fuelType) && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 text-xs font-semibold">
                    {[vinResult.engineDisplacement, vinResult.fuelType]
                      .filter(Boolean)
                      .join(" • ")}
                  </span>
                )}

                {(vinResult.plantCountry || vinResult.region) && (
                  <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-navy-900/10 text-navy-900 text-xs font-semibold">
                    Menşei: {vinResult.plantCountry || vinResult.region}
                  </span>
                )}

                {vinResult.suggestedEcuFamilies?.map((fam) => (
                  <span
                    key={fam}
                    className="inline-flex items-center px-2.5 py-1 rounded-full bg-orange-100 text-orange-800 text-xs font-semibold"
                  >
                    {fam}
                  </span>
                ))}
              </div>

              {compatibleParts.length > 0 && (
                <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy-900 flex items-center gap-1.5">
                      <Cpu className="w-3.5 h-3.5 text-orange-500" />
                      Bu Şaseye Uyumlu Arşivdeki Beyinler ({compatibleParts.length})
                    </span>
                    <span className="text-[11px] text-slate-500">
                      Seçmek için parçaya tıklayın
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-0.5">
                    {compatibleParts.map((part) => {
                      const isSelected = partCode === part.oemCode;
                      return (
                        <button
                          key={part.id}
                          type="button"
                          onClick={() => {
                            setPartCode(part.oemCode);
                            setSelectedBrand(part.brand);
                            if (part.category) {
                              setCategory(part.category);
                            }
                            setShowSuggestions(false);
                            setSubmitError(null);
                          }}
                          className={`text-left p-2.5 rounded-lg border transition-[border-color,background-color] duration-150 ease-out cursor-pointer ${
                            isSelected
                              ? "border-orange-500 bg-orange-50/70 ring-1 ring-orange-500/30"
                              : "border-slate-200 hover:border-orange-400 hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs font-bold text-navy-900 truncate">
                              {part.oemCode}
                            </span>
                                          </div>
                          <div className="flex items-center justify-between gap-2 mt-1 text-[11px] text-slate-600">
                            <span className="truncate">
                              {part.manufacturer} • {part.model}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold shrink-0">
                              {part.category}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Optional Fields: Name, Category, Note */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label
              htmlFor={`${instanceId}-name`}
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Ad Soyad / Servis Adı (Opsiyonel)
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${instanceId}-name`}
                type="text"
                autoComplete="name"
                enterKeyHint="next"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="Örn: Ahmet Usta"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none text-base sm:text-sm text-slate-900"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor={`${instanceId}-category`}
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Parça Kategorisi
            </label>
            <div className="relative">
              <Layers className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id={`${instanceId}-category`}
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none text-base sm:text-sm text-slate-900 bg-white"
              >
                {PART_CATEGORIES.map((cat) => (
                  <option key={cat.code} value={cat.code}>
                    {cat.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor={`${instanceId}-note`}
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Not / Açıklama (Opsiyonel)
            </label>
            <div className="relative">
              <FileText className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id={`${instanceId}-note`}
                type="text"
                autoComplete="off"
                enterKeyHint="done"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Örn: Su almış, kodlanacak"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 focus:border-orange-500 outline-none text-base sm:text-sm text-slate-900"
              />
            </div>
          </div>
        </div>

          </div>
        </details>

        {/* Ek hizmetler: eski beyin iadesi ve şase programlama */}
        {serviceSettings && (showCoreExchange || showVinProgramming) && (
          <fieldset className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
            <legend className="px-0.5 text-[11px] font-bold text-navy-900 uppercase tracking-wide">
              Ek Hizmetler
            </legend>

            {showCoreExchange && (
              <label
                htmlFor={`${instanceId}-core-exchange`}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors duration-150 ${
                  coreExchange
                    ? "border-orange-300 bg-orange-50/80"
                    : "border-slate-200 bg-white hover:border-orange-300"
                }`}
              >
                <input
                  id={`${instanceId}-core-exchange`}
                  type="checkbox"
                  checked={coreExchange}
                  onChange={(e) => setCoreExchange(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-orange-500 cursor-pointer"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-navy-950">
                    Eski beynimi iade edeceğim — depozito{" "}
                    {formatTRY(serviceSettings.coreDepositAmount)}{" "}
                    <span className="text-[11px] font-semibold text-orange-700">
                      (sipariş tesliminde iade edilir)
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-600 leading-relaxed">
                    {serviceSettings.coreExchangeDescription ||
                      "Eski beyninizi kargoyla gönderin; depozito siparişte tahsil edilir, yeni beyin tesliminde iade edilir."}
                  </span>
                </span>
              </label>
            )}

            {showVinProgramming && (
              <label
                htmlFor={`${instanceId}-vin-programming`}
                className={`flex items-start gap-3 rounded-xl border p-3 cursor-pointer transition-colors duration-150 ${
                  vinProgramming
                    ? "border-orange-300 bg-orange-50/80"
                    : "border-slate-200 bg-white hover:border-orange-300"
                }`}
              >
                <input
                  id={`${instanceId}-vin-programming`}
                  type="checkbox"
                  checked={vinProgramming}
                  onChange={(e) => setVinProgramming(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-orange-500 cursor-pointer"
                />
                <span className="min-w-0">
                  <span className="block text-sm font-bold text-navy-950">
                    Şase numarasından programlama/klonlama yapılsın (+
                    {formatTRY(serviceSettings.vinProgrammingFee)})
                  </span>
                  <span className="mt-0.5 block text-[11px] text-slate-600 leading-relaxed">
                    {serviceSettings.vinProgrammingDescription ||
                      "Beyniniz şase numaranıza göre programlanıp klonlanır; aracınıza takınca çalışır."}
                  </span>
                </span>
              </label>
            )}
          </fieldset>
        )}

        <label
          htmlFor={`${instanceId}-kvkk`}
          className="flex items-start gap-2.5 cursor-pointer text-[11.5px] leading-relaxed text-slate-600"
        >
          <input
            id={`${instanceId}-kvkk`}
            type="checkbox"
            required
            checked={kvkkAccepted}
            onChange={(e) => setKvkkAccepted(e.target.checked)}
            className="mt-0.5 h-4 w-4 shrink-0 accent-orange-500 cursor-pointer"
          />
          <span>
            <Link
              href="/kvkk"
              target="_blank"
              rel="noopener noreferrer"
              className="font-bold text-orange-700 underline"
            >
              KVKK aydınlatma metnini
            </Link>{" "}
            okudum; kişisel verilerimin talebim kapsamında işlenmesini kabul ediyorum.
          </span>
        </label>

        {otpNotice && !otpSentTo && (
          <p className="text-xs font-semibold text-orange-700">{otpNotice}</p>
        )}

        {otpSentTo && otpSentTo === customerPhone.trim() && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 space-y-2">
            <label
              htmlFor={`${instanceId}-otp`}
              className="flex items-center gap-1.5 text-xs font-bold text-navy-900"
            >
              <ShieldCheck className="h-4 w-4 text-emerald-600" />
              SMS Doğrulama Kodu
            </label>
            {otpNotice && <p className="text-xs text-slate-600">{otpNotice}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <input
                id={`${instanceId}-otp`}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ""))}
                placeholder="123456"
                className="w-36 min-h-[44px] rounded-lg border border-emerald-300 bg-white px-3 text-center font-mono text-lg tracking-[0.3em] text-navy-900 focus:outline-none focus:ring-2 focus:ring-emerald-500/30"
              />
              <button
                type="button"
                onClick={() => void requestOtp(customerPhone.trim())}
                className="min-h-[44px] rounded-lg px-3 text-xs font-semibold text-emerald-800 underline"
              >
                Kodu tekrar gönder
              </button>
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="submit"
          disabled={submitting}
          className="w-full py-3.5 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-bold text-base transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] flex items-center justify-center gap-2 cursor-pointer"
        >
          {submitting ? (
            <>
              <Loader2 className="w-5 h-5 animate-spin" />
              <span>Talebiniz Oluşturuluyor...</span>
            </>
          ) : (
            <>
              <span>Talep Oluştur</span>
            </>
          )}
        </button>

        <p className="text-center text-xs leading-relaxed text-slate-500 text-balance">
          Hesap açmadan talep oluşturabilir ve takip kodunuzla sorgulayabilirsiniz. Hesap,
          tüm taleplerinizi tek yerde görmek içindir.
        </p>
      </form>
      <OfflineInquiryFlusher />
    </div>
  );
}
