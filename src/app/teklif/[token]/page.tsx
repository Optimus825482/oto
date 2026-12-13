"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ShieldCheck,
  Lock,
  CheckCircle2,
  Building2,
  User,
  MapPin,
  Cpu,
  CarFront,
  ArrowRight,
  Loader2,
  AlertCircle,
  Truck,
  Microscope,
  ReceiptText,
  Sparkles,
  RefreshCw,
} from "lucide-react";
import { Header } from "@/components/storefront/Header";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";
import { PhotoGallery } from "@/components/ui/PhotoGallery";
import { PART_CATEGORIES, formatTRY } from "@/types/domain";
import type { SystemSettingsDTO } from "@/lib/settings";

interface OfferDetails {
  code: string;
  partCode: string | null;
  vin: string | null;
  brand: string | null;
  category: string;
  status: string;
  customerOfferPrice: number | null;
  createdAt: string;
  orderNo: string | null;
  paymentStatus: string | null;
  paidCustomerPrice?: number | null;
  photos?: string[];
}

function getCategoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

export default function OfferPaymentPage() {
  const params = useParams<{ token: string }>();
  const token = params?.token ? decodeURIComponent(params.token) : "";

  const [offer, setOffer] = useState<OfferDetails | null>(null);
  const [settings, setSettings] = useState<SystemSettingsDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [vinProgrammingRequested, setVinProgrammingRequested] = useState(false);
  const [coreExchangeRequested, setCoreExchangeRequested] = useState(false);

  const [deliveryAddress, setDeliveryAddress] = useState("");
  const [invoiceType, setInvoiceType] = useState<"INDIVIDUAL" | "CORPORATE">(
    "INDIVIDUAL"
  );
  const [companyTitle, setCompanyTitle] = useState("");
  const [taxNumber, setTaxNumber] = useState("");
  const [taxOffice, setTaxOffice] = useState("");

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [city, setCity] = useState("");

  const [contractAccepted, setContractAccepted] = useState(false);
  const [paying, setPaying] = useState(false);
  const [payError, setPayError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  /** Ödeme sayfasından dönüş sonucu (?odeme=...). */
  const [returnStatus, setReturnStatus] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setReturnStatus(new URLSearchParams(window.location.search).get("odeme"));
    async function loadOffer() {
      if (!token) return;
      setLoading(true);
      setLoadError(null);
      try {
        const res = await fetch(`/api/offers/${encodeURIComponent(token)}`, { cache: "no-store" });
        const json = await res.json();
        if (!res.ok) {
          if (!cancelled) {
            setLoadError(json.error || "Teklif bulunamadı.");
          }
          return;
        }
        if (!cancelled) {
          setOffer(json.offer);
          if (json.settings) {
            setSettings(json.settings);
          }
        }
      } catch {
        if (!cancelled) {
          setLoadError("Teklif bilgileri yüklenirken bağlantı hatası oluştu.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }
    loadOffer();
    return () => {
      cancelled = true;
    };
  }, [token]);

  async function handleSubmitPayment(e: React.FormEvent) {
    e.preventDefault();
    setPayError(null);
    if (!contractAccepted) {
      setPayError(
        "Devam etmek için mesafeli satış sözleşmesini ve ön bilgilendirme formunu onaylamanız gerekir."
      );
      return;
    }

    const errors: Record<string, string> = {};
    if (fullName.trim().length < 2) {
      errors.fullName = "Lütfen ad ve soyadınızı giriniz.";
    }
    if (!email.trim()) {
      errors.email = "Lütfen e-posta adresinizi giriniz.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      errors.email = "Geçerli bir e-posta adresi giriniz.";
    }
    if (city.trim().length < 2) {
      errors.city = "Lütfen şehir bilgisini giriniz.";
    }
    if (deliveryAddress.trim().length < 10) {
      errors.deliveryAddress =
        "Teslimat adresi en az 10 karakter olmalıdır (il/ilçe dahil).";
    }

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setPayError("Lütfen işaretli alanları kontrol edip tekrar deneyiniz.");
      return;
    }

    setPaying(true);
    try {
      const taxInfo =
        invoiceType === "CORPORATE"
          ? {
              companyTitle: companyTitle.trim() || undefined,
              taxNumber: taxNumber.trim() || undefined,
              taxOffice: taxOffice.trim() || undefined,
            }
          : undefined;

      const res = await fetch(`/api/offers/${encodeURIComponent(token)}/pay`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: fullName.trim(),
          email: email.trim(),
          city: city.trim(),
          deliveryAddress: deliveryAddress.trim(),
          invoiceType,
          taxInfo,
          coreExchangeRequested:
            Boolean(settings?.enableCoreExchange) && coreExchangeRequested,
          vinProgrammingRequested:
            Boolean(settings?.enableVinProgramming) && vinProgrammingRequested,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        setPayError(json.error || "Ödeme işlemi tamamlanamadı.");
        setPaying(false);
        return;
      }

      window.location.assign(json.paymentUrl);
    } catch {
      setPayError("Ödeme sırasında sunucuyla iletişim kurulamadı.");
      setPaying(false);
    }
  }

  const basePrice = offer?.customerOfferPrice ?? 0;
  const activeVinFee =
    settings?.enableVinProgramming && vinProgrammingRequested
      ? settings.vinProgrammingFee
      : 0;
  const activeCoreDiscount =
    settings?.enableCoreExchange && coreExchangeRequested
      ? settings.coreDepositAmount
      : 0;
  const finalPayableAmount =
    offer?.customerOfferPrice != null
      ? Math.max(0, basePrice + activeVinFee - activeCoreDiscount)
      : 0;

  if (paying) {
    return (
      <BrandLoadingScreen
        title="Ödeme Sayfası Açılıyor"
        subtitle="Kart bilgileriniz güvenli ödeme sayfasında alınacak..."
        badge="14 GÜN KOŞULSUZ İADE GÜVENCESİ"
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
            <span className="text-sm font-medium">
              Test onaylı teklifiniz yükleniyor...
            </span>
          </div>
        ) : loadError || !offer ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4 shadow-sm max-w-xl mx-auto">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <h1 className="text-lg font-extrabold text-navy-900">
              Teklif Görüntülenemedi
            </h1>
            <p className="text-sm text-slate-600">
              {loadError || "Bu teklif bağlantısı geçersiz veya süresi dolmuş."}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold"
            >
              Ana Sayfaya Dön
            </Link>
          </div>
        ) : offer.orderNo ? (
          /* Success / Already Paid Confirmation Card */
          <div className="bg-white rounded-3xl border-2 border-emerald-500 shadow-lg p-6 sm:p-10 max-w-2xl mx-auto space-y-6">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <span className="inline-block px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 text-xs font-extrabold border border-emerald-200">
                  GÜVENCE HESABI ÖDEMESİ ONAYLANDI
                </span>
                <h1 className="text-2xl font-extrabold text-navy-900">
                  Siparişiniz Oluşturuldu:{" "}
                  <span className="font-mono text-orange-700">
                    {offer.orderNo}
                  </span>
                </h1>
                <p className="text-sm text-slate-600">
                  Ödemeniz alındı. Parçanız test edildikten sonra kargoya verilecek.
                </p>
              </div>
            </div>

            <div className="bg-slate-50 rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Talep Takip Kodu
                </div>
                <div className="font-mono font-bold text-navy-900">
                  {offer.code}
                </div>
              </div>
              <div>
                <div className="text-xs font-semibold text-slate-500">
                  Ödenen Tutar (KDV &amp; Kargo Dahil)
                </div>
                <div className="font-extrabold text-emerald-700">
                  {formatTRY(
                    offer.paidCustomerPrice ??
                      offer.customerOfferPrice ??
                      0
                  )}
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                href={`/takip/${offer.code}`}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-sm font-bold shadow-sm transition-colors"
              >
                <span>8 Adım Canlı Sipariş Takibine Git</span>
                <ArrowRight className="w-4 h-4 text-orange-400" />
              </Link>
              <Link
                href="/"
                className="px-5 py-3.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-sm font-semibold text-slate-700"
              >
                Ana Sayfaya Dön
              </Link>
            </div>
          </div>
        ) : (
          /* Offer Summary + Checkout Form */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left: Offer Details & Escrow Guarantee */}
            <div className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="bg-navy-900 px-5 py-4 text-white">
                  <div className="text-xs font-bold uppercase tracking-wider text-orange-400">
                    Size Özel Test Onaylı Teklif
                  </div>
                  <h1 className="text-lg font-extrabold mt-0.5">
                    Talep Kodu:{" "}
                    <span className="font-mono">{offer.code}</span>
                  </h1>
                </div>

                <div className="p-5 space-y-4">
                  <div className="space-y-2.5 text-sm">
                    <div className="flex items-center justify-between gap-2 py-2 border-b border-slate-100">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <Cpu className="w-4 h-4 text-orange-500" />
                        Parça / Beyin Kodu
                      </span>
                      <span className="font-mono font-bold text-navy-900">
                        {offer.partCode || "-"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 py-2 border-b border-slate-100">
                      <span className="text-slate-500 flex items-center gap-1.5">
                        <CarFront className="w-4 h-4 text-navy-900" />
                        Araç / Kategori
                      </span>
                      <span className="font-bold text-navy-900 text-right">
                        {offer.brand || "Belirtilmedi"} •{" "}
                        {getCategoryLabel(offer.category)}
                      </span>
                    </div>

                    {offer.vin && (
                      <div className="flex items-center justify-between gap-2 py-2 border-b border-slate-100">
                        <span className="text-slate-500">Şase (VIN)</span>
                        <span className="font-mono text-xs font-bold text-slate-700">
                          {offer.vin}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Gerçek parça görseli */}
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <span className="text-xs font-bold uppercase tracking-wide text-slate-500">
                        Gerçek Parça Görseli
                      </span>
                      {(offer.photos ?? []).length > 0 && (
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-bold text-emerald-700">
                          Tedarikçi tarafından yüklendi
                        </span>
                      )}
                    </div>
                    <PhotoGallery
                      photos={offer.photos ?? []}
                      alt={`${offer.partCode ?? offer.code} gerçek parça fotoğrafı`}
                      emptyText="Tedarikçi bu parça için henüz görsel eklemedi. Görseli olan tekliflerde burada görünür."
                      caption="Görseller bilgilendirme amaçlıdır; parça test edildikten sonra gönderilir."
                    />
                  </div>

                  {/* Price Box */}
                  <div className="bg-orange-50 border border-orange-200 rounded-2xl p-4 space-y-2">
                    <div className="text-xs font-bold text-orange-800 uppercase">
                      Toplam Ödenecek Tutar
                    </div>
                    <div className="text-3xl font-extrabold text-navy-900">
                      {offer.customerOfferPrice != null
                        ? formatTRY(finalPayableAmount)
                        : "-"}
                    </div>

                    {(activeVinFee > 0 || activeCoreDiscount > 0) &&
                      offer.customerOfferPrice != null && (
                        <div className="pt-2 border-t border-orange-200/80 space-y-1 text-xs">
                          <div className="flex items-center justify-between text-slate-700">
                            <span>Temel Parça Teklifi</span>
                            <span className="font-bold">
                              {formatTRY(basePrice)}
                            </span>
                          </div>
                          {activeVinFee > 0 && (
                            <div className="flex items-center justify-between text-navy-900">
                              <span>+ Şaseye Göre Programlama (Tak-Çalıştır)</span>
                              <span className="font-bold">
                                +{formatTRY(activeVinFee)}
                              </span>
                            </div>
                          )}
                          {activeCoreDiscount > 0 && (
                            <div className="flex items-center justify-between text-emerald-700">
                              <span>
                                - Eski Arızalı Beyin İadesi (Core Exchange)
                              </span>
                              <span className="font-bold">
                                -{formatTRY(activeCoreDiscount)}
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                    <p className="text-xs font-semibold text-emerald-700">
                      KDV, test ve kargo dahil
                    </p>
                  </div>

                  <p className="flex items-start gap-2 text-xs text-slate-600">
                    <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>Test edilmiş parça, e-fatura ve 14 gün iade güvencesi.</span>
                  </p>
                </div>
              </div>
            </div>

            {/* Right: Optional Add-ons + Checkout Form */}
            <div className="lg:col-span-7 space-y-4">
              {(settings?.enableVinProgramming ||
                settings?.enableCoreExchange) && (
                <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
                  <div className="text-xs font-bold uppercase tracking-wider text-navy-900">
                    Ek hizmetler (isteğe bağlı)
                  </div>

                  {settings?.enableVinProgramming && (
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer ${
                        vinProgrammingRequested
                          ? "border-orange-500 bg-orange-50/70 ring-1 ring-orange-500/20"
                          : "border-slate-200 bg-slate-50/60 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={vinProgrammingRequested}
                        onChange={(e) =>
                          setVinProgrammingRequested(e.target.checked)
                        }
                        className="mt-1 w-4 h-4 accent-orange-500 rounded shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-navy-900 inline-flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4 text-orange-500 shrink-0" />
                            <span>
                              Aracınıza göre programlama
                            </span>
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-orange-100 text-orange-800 text-xs font-extrabold">
                            +{formatTRY(settings.vinProgrammingFee)}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Parça aracınıza göre hazırlanır, tak-çalıştır gelir.
                        </p>
                      </div>
                    </label>
                  )}

                  {settings?.enableCoreExchange && (
                    <label
                      className={`flex items-start gap-3 p-3.5 rounded-xl border transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer ${
                        coreExchangeRequested
                          ? "border-emerald-500 bg-emerald-50/70 ring-1 ring-emerald-500/20"
                          : "border-slate-200 bg-slate-50/60 hover:bg-slate-50"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={coreExchangeRequested}
                        onChange={(e) =>
                          setCoreExchangeRequested(e.target.checked)
                        }
                        className="mt-1 w-4 h-4 accent-emerald-600 rounded shrink-0"
                      />
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-extrabold text-navy-900 inline-flex items-center gap-1.5">
                            <RefreshCw className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>
                              Eski parçamı geri göndereceğim
                            </span>
                          </span>
                          <span className="px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-xs font-extrabold">
                            -{formatTRY(settings.coreDepositAmount)} indirim
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          İade kargo kodu gönderilir; 14 gün içinde yollamanız yeterli.
                        </p>
                      </div>
                    </label>
                  )}
                </div>
              )}

              {returnStatus === "inceleniyor" && !payError ? (
                <div
                  role="status"
                  className="bg-white rounded-2xl border border-amber-200 p-6 shadow-sm text-amber-950 space-y-2"
                >
                  <p className="text-sm font-bold">
                    Ödemeniz alındı, siparişiniz inceleniyor.
                  </p>
                  <p className="text-xs leading-relaxed text-amber-900">
                    Tekrar ödeme yapmanıza gerek yoktur. Ekibimiz işleminizi kısa
                    süre içinde tamamlayarak SMS ile bilgi verecektir.
                  </p>
                </div>
              ) : (
              <form
                onSubmit={handleSubmitPayment}
                className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6"
              >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <h2 className="text-lg font-extrabold text-navy-900 flex items-center gap-2">
                    <Lock className="w-5 h-5 text-emerald-600" />
                    <span>Teslimat ve ödeme</span>
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Kart bilgileriniz güvenli ödeme sayfasında alınır; sitemizde saklanmaz.
                  </p>
                </div>
              </div>

              {returnStatus === "basarisiz" && !payError && (
                <p role="status" className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
                  Ödeme tamamlanamadı. Tekrar deneyebilirsiniz.
                </p>
              )}

              {payError && (
                <div role="alert" className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
                  <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  <span>{payError}</span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label htmlFor="full-name" className="block text-xs font-semibold text-slate-600 mb-1">
                    Ad Soyad *
                  </label>
                  <input
                    id="full-name"
                    type="text"
                    autoComplete="name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.fullName)}
                    aria-describedby={fieldErrors.fullName ? "full-name-error" : undefined}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm text-slate-900"
                  />
                  {fieldErrors.fullName && (
                    <p id="full-name-error" role="alert" className="mt-1 text-xs font-semibold text-rose-700">
                      {fieldErrors.fullName}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="email" className="block text-xs font-semibold text-slate-600 mb-1">
                    E-Posta *
                  </label>
                  <input
                    id="email"
                    type="email"
                    autoComplete="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.email)}
                    aria-describedby={fieldErrors.email ? "email-error" : undefined}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm text-slate-900"
                  />
                  {fieldErrors.email && (
                    <p id="email-error" role="alert" className="mt-1 text-xs font-semibold text-rose-700">
                      {fieldErrors.email}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="city" className="block text-xs font-semibold text-slate-600 mb-1">
                    Şehir *
                  </label>
                  <input
                    id="city"
                    type="text"
                    autoComplete="address-level1"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    aria-invalid={Boolean(fieldErrors.city)}
                    aria-describedby={fieldErrors.city ? "city-error" : undefined}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-base sm:text-sm text-slate-900"
                  />
                  {fieldErrors.city && (
                    <p id="city-error" role="alert" className="mt-1 text-xs font-semibold text-rose-700">
                      {fieldErrors.city}
                    </p>
                  )}
                </div>
              </div>

              {/* 1. Delivery Address */}
              <div>
                <label
                  htmlFor="delivery-address"
                  className="block text-xs font-bold text-navy-900 uppercase tracking-wide mb-1.5"
                >
                  <span className="inline-flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-orange-500" />
                    Teslimat Adresi *
                  </span>
                </label>
                <textarea
                  id="delivery-address"
                  rows={3}
                  required
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  aria-invalid={Boolean(fieldErrors.deliveryAddress)}
                  aria-describedby={
                    fieldErrors.deliveryAddress ? "delivery-address-error" : undefined
                  }
                  placeholder="Servis veya açık teslimat adresinizi il/ilçe ile birlikte giriniz..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-sm text-slate-900"
                />
                {fieldErrors.deliveryAddress && (
                  <p
                    id="delivery-address-error"
                    role="alert"
                    className="mt-1 text-xs font-semibold text-rose-700"
                  >
                    {fieldErrors.deliveryAddress}
                  </p>
                )}
              </div>

              {/* 2. Invoice Type Toggle */}
              <div className="space-y-3">
                <span className="block text-xs font-bold text-navy-900 uppercase tracking-wide">
                  Fatura Tipi
                </span>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setInvoiceType("INDIVIDUAL")}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer ${
                      invoiceType === "INDIVIDUAL"
                        ? "border-orange-500 bg-orange-50 text-navy-900 ring-2 ring-orange-500/20"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <User className="w-4 h-4 text-orange-500 shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold">
                        Bireysel E-Arşiv
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Adınıza resmi fatura
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => setInvoiceType("CORPORATE")}
                    className={`p-3 rounded-xl border text-left flex items-center gap-2.5 transition-[border-color,background-color,box-shadow] duration-150 cursor-pointer ${
                      invoiceType === "CORPORATE"
                        ? "border-orange-500 bg-orange-50 text-navy-900 ring-2 ring-orange-500/20"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <Building2 className="w-4 h-4 text-navy-900 shrink-0" />
                    <div>
                      <div className="text-xs sm:text-sm font-bold">
                        Kurumsal E-Fatura
                      </div>
                      <div className="text-[11px] text-slate-500">
                        Şirket / Oto Servis
                      </div>
                    </div>
                  </button>
                </div>

                {invoiceType === "CORPORATE" && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3.5 rounded-xl border border-slate-200">
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Firma Ünvanı (Opsiyonel)
                      </label>
                      <input
                        type="text"
                        value={companyTitle}
                        onChange={(e) => setCompanyTitle(e.target.value)}
                        placeholder="Örn: Şahin Oto Elektronik Ltd. Şti."
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:border-orange-500"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Vergi Numarası / TCKN
                      </label>
                      <input
                        type="text"
                        value={taxNumber}
                        onChange={(e) => setTaxNumber(e.target.value)}
                        placeholder="10 veya 11 haneli no"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono outline-none focus:border-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-600 mb-1">
                        Vergi Dairesi
                      </label>
                      <input
                        type="text"
                        value={taxOffice}
                        onChange={(e) => setTaxOffice(e.target.value)}
                        placeholder="Örn: Maslak"
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm outline-none focus:border-orange-500"
                      />
                    </div>
                  </div>
                )}
              </div>

              <label
                htmlFor="contract-accepted"
                className="flex items-start gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 cursor-pointer"
              >
                <input
                  id="contract-accepted"
                  type="checkbox"
                  required
                  checked={contractAccepted}
                  onChange={(e) => setContractAccepted(e.target.checked)}
                  className="mt-0.5 h-5 w-5 shrink-0 accent-orange-500 cursor-pointer"
                />
                <span className="text-xs leading-relaxed text-slate-700">
                  <Link
                    href="/mesafeli-satis"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-bold text-orange-700 underline"
                  >
                    Mesafeli satış sözleşmesi ve ön bilgilendirme formunu
                  </Link>{" "}
                  okudum, kabul ediyorum.{" "}
                  <Link
                    href="/iade-kosullari"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-orange-700 underline"
                  >
                    İade koşulları
                  </Link>{" "}
                  ve{" "}
                  <Link
                    href="/kvkk"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-semibold text-orange-700 underline"
                  >
                    KVKK aydınlatma metni
                  </Link>
                  .
                </span>
              </label>

              <button
                type="submit"
                disabled={paying || !contractAccepted}
                className="w-full py-4 px-6 rounded-xl bg-orange-500 hover:bg-orange-600 disabled:opacity-60 text-white font-extrabold text-sm sm:text-base shadow-md transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] flex items-center justify-center gap-2 cursor-pointer"
              >
                {paying ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    <span>Ödeme Sayfası Açılıyor...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>
                      Güvence Hesabına Güvenli Öde (
                      {offer.customerOfferPrice != null
                        ? formatTRY(finalPayableAmount)
                        : ""}
                      )
                    </span>
                  </>
                )}
              </button>
            </form>
            )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
