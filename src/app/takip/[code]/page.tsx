"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CarFront,
  Check,
  CheckCircle2,
  Cpu,
  CreditCard,
  Loader2,
  PackageCheck,
  ReceiptText,
  RefreshCw,
  Share2,
  ShieldCheck,
  Truck,
  AlertCircle,
  Lock,
} from "lucide-react";
import { Header } from "@/components/storefront/Header";
import { OrderTimeline } from "@/components/storefront/OrderTimeline";
import { BrandLoadingScreen } from "@/components/ui/BrandLoadingScreen";
import { PhotoGallery } from "@/components/ui/PhotoGallery";
import {
  INQUIRY_STATUS_LABELS,
  PART_CATEGORIES,
} from "@/types/domain";

/** phone4 doğrulanmadan API yalnızca durum özeti döner (verified: false). */
interface InquiryTrackingData {
  verified?: boolean;
  code: string;
  status: string;
  partCode: string | null;
  vin: string | null;
  brand: string | null;
  category: string;
  customerOfferPrice: number | null;
  paymentToken: string | null;
  createdAt: string;
  updatedAt: string;
  photos: string[];
  order: {
    orderNo: string;
    status: string;
    paymentStatus: string;
    outboundCargoCode: string | null;
    outboundTrackingNo: string | null;
    invoiceNo: string | null;
    returnDeadlineAt: string | null;
    certificateCode: string | null;
    testResult: "PASS" | "FAIL" | null;
    testedAt: string | null;
  } | null;
}

/** Telefon son 4 hane bu sekmede saklanır; sayfa yenilenince tekrar sorulmaz. */
const phone4StorageKey = (code: string) => `obp_track_p4_${code.toUpperCase()}`;

function readStoredPhone4(code: string): string | null {
  try {
    return window.sessionStorage.getItem(phone4StorageKey(code));
  } catch {
    return null;
  }
}

function storePhone4(code: string, value: string | null) {
  try {
    if (value) window.sessionStorage.setItem(phone4StorageKey(code), value);
    else window.sessionStorage.removeItem(phone4StorageKey(code));
  } catch {
    // depolama yoksa yalnızca bu görüntülemede geçerli
  }
}

function getCategoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

export default function TrackingDetailPage() {
  const params = useParams<{ code: string }>();
  const rawCode = params?.code ? decodeURIComponent(params.code) : "";

  const [data, setData] = useState<InquiryTrackingData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [returnReason, setReturnReason] = useState("");
  const [returnSubmitting, setReturnSubmitting] = useState(false);
  const [returnError, setReturnError] = useState<string | null>(null);
  const [returnDone, setReturnDone] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const [phone4, setPhone4] = useState<string | null>(null);
  const [phone4Input, setPhone4Input] = useState("");
  const [phone4Error, setPhone4Error] = useState<string | null>(null);

  async function handleShare() {
    if (!rawCode) return;
    const url = `${window.location.origin}/takip/${encodeURIComponent(rawCode)}`;
    const title = "OtoBeyinPazari.com Sipariş Takibi";
    const text = `${rawCode} takip kodu ile sipariş durumunu görüntüleyin.`;

    try {
      if (typeof navigator.share === "function") {
        await navigator.share({ title, text, url });
        return;
      }
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(url);
        setShareFeedback("Bağlantı kopyalandı");
        window.setTimeout(() => setShareFeedback(null), 2000);
      }
    } catch {
      // Kullanıcı paylaşımı iptal etti veya pano izni verilmedi.
    }
  }

  async function handleReturnRequest() {
    if (!data) return;
    setReturnSubmitting(true);
    setReturnError(null);
    try {
      const res = await fetch(
        `/api/inquiries/${encodeURIComponent(data.code)}/return`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            reason: returnReason.trim() || undefined,
            phone4: phone4 ?? undefined,
          }),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setReturnError(json.error || "İade talebi oluşturulamadı.");
        return;
      }
      setReturnDone(true);
      await fetchTracking(data.code, phone4);
    } catch {
      setReturnError("Bağlantı hatası oluştu. Lütfen tekrar deneyiniz.");
    } finally {
      setReturnSubmitting(false);
    }
  }

  async function fetchTracking(targetCode: string, p4: string | null = phone4) {
    if (!targetCode) return;
    setLoading(true);
    setError(null);
    try {
      const query = `code=${encodeURIComponent(targetCode)}${
        p4 ? `&phone4=${encodeURIComponent(p4)}` : ""
      }`;
      const res = await fetch(`/api/inquiries?${query}`);
      const json = await res.json();
      if (p4 && (res.status === 403 || res.status === 429)) {
        // Son 4 hane hatalı: kaydı unut, durum özetine dön.
        setPhone4Error(json.error || "Telefon numarası doğrulanamadı.");
        setPhone4(null);
        storePhone4(targetCode, null);
        await fetchTracking(targetCode, null);
        return;
      }
      if (!res.ok) {
        setError(
          res.status === 404
            ? "Bu takip koduna ait talep bulunamadı. Kodu SMS'te geldiği şekliyle kontrol ediniz."
            : json.error || "Takip bilgileri şu an alınamıyor. Lütfen tekrar deneyiniz."
        );
        setData(null);
        return;
      }
      setData(json.inquiry);
      if (p4 && json.inquiry?.verified) {
        setPhone4Error(null);
        storePhone4(targetCode, p4);
      }
    } catch {
      setError("Takip bilgileri alınırken bir bağlantı hatası oluştu.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const stored = rawCode ? readStoredPhone4(rawCode) : null;
    setPhone4(stored);
    fetchTracking(rawCode, stored);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rawCode]);

  function handlePhone4Submit(e: React.FormEvent) {
    e.preventDefault();
    const digits = phone4Input.replace(/\D/g, "");
    if (digits.length !== 4) {
      setPhone4Error("Lütfen telefon numaranızın son 4 hanesini giriniz.");
      return;
    }
    setPhone4(digits);
    void fetchTracking(rawCode, digits);
  }

  const statusLabel = data
    ? INQUIRY_STATUS_LABELS[data.status] ?? data.status
    : "";

  if (loading && !data) {
    return (
      <BrandLoadingScreen
        title={rawCode ? `Takip Kodu: ${rawCode}` : "Canlı Sipariş Takibi"}
        subtitle="Sipariş ve test laboratuvarı kayıtları getiriliyor..."
        badge="CANLI SİPARİŞ TAKİBİ"
      />
    );
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {/* Top Breadcrumb & Refresh */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/takip"
            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-navy-900 hover:text-orange-600 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Başka Takip Kodu Sorgula</span>
          </Link>

          {rawCode && (
            <div className="flex items-center gap-2">
              <span
                aria-live="polite"
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700"
              >
                {shareFeedback && (
                  <>
                    <Check className="w-3.5 h-3.5" />
                    {shareFeedback}
                  </>
                )}
              </span>
              <button
                type="button"
                onClick={handleShare}
                className="inline-flex min-h-[44px] items-center gap-1.5 px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Paylaş</span>
              </button>
              <button
                type="button"
                onClick={() => fetchTracking(rawCode, phone4)}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                />
                <span>Durumu Yenile</span>
              </button>
            </div>
          )}
        </div>

        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-8 h-8 animate-spin text-orange-500" />
            <span className="text-sm font-medium">
              {rawCode} takip kaydı yükleniyor...
            </span>
          </div>
        ) : error || !data ? (
          <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-4 shadow-sm">
            <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-extrabold text-navy-900">
                Takip Kaydı Bulunamadı
              </h1>
              {rawCode && (
                <p className="text-xs font-mono text-slate-500">
                  Sorgulanan kod: {rawCode}
                </p>
              )}
              <p className="text-sm text-slate-600">
                {error || "Girdiğiniz takip koduna ait talep bulunamadı."}
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/takip"
                className="px-5 py-2.5 rounded-xl bg-navy-900 text-white text-sm font-bold transition-transform duration-150 ease-out active:scale-[0.97]"
              >
                Tekrar Ara
              </Link>
              <Link
                href="/"
                className="px-5 py-2.5 rounded-xl bg-orange-500 text-white text-sm font-bold transition-[transform,background-color] duration-150 ease-out hover:bg-orange-600 active:scale-[0.97]"
              >
                Yeni Talep Oluştur
              </Link>
            </div>
          </div>
        ) : !data.verified ? (
          <>
            <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-lg sm:text-xl font-extrabold text-navy-900 bg-slate-100 px-3 py-1 rounded-xl border border-slate-200">
                  {data.code}
                </span>
                <span className="px-3 py-1 rounded-full text-xs font-bold bg-orange-100 text-orange-800">
                  {statusLabel}
                </span>
              </div>
              <p className="text-xs text-slate-500">
                Son Güncelleme: {new Date(data.updatedAt).toLocaleString("tr-TR")}
              </p>
              <form
                onSubmit={handlePhone4Submit}
                className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-start gap-2">
                  <Lock className="mt-0.5 h-4 w-4 shrink-0 text-orange-500" />
                  <p className="text-sm text-slate-700">
                    Teklif, ödeme ve kargo detaylarını görmek için talepte kullandığınız
                    telefon numarasının <strong>son 4 hanesini</strong> giriniz.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <label htmlFor="track-phone4" className="sr-only">
                    Telefon numaranızın son 4 hanesi
                  </label>
                  <input
                    id="track-phone4"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={4}
                    value={phone4Input}
                    onChange={(e) => setPhone4Input(e.target.value.replace(/\D/g, ""))}
                    placeholder="4567"
                    className="w-28 min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-center font-mono text-lg tracking-[0.3em] text-navy-900 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                  />
                  <button
                    type="submit"
                    disabled={loading}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-lg bg-navy-900 px-4 text-sm font-bold text-white disabled:opacity-50"
                  >
                    <ShieldCheck className="h-4 w-4" />
                    <span>Detayları Göster</span>
                  </button>
                </div>
                {phone4Error && (
                  <p role="alert" className="text-xs font-semibold text-rose-700">
                    {phone4Error}
                  </p>
                )}
                {data.status === "OFFER_SENT" && (
                  <p className="text-xs text-slate-500">
                    Teklif bağlantısı SMS ile de gönderildi; SMS&apos;teki linkten doğrudan
                    ödeme yapabilirsiniz.
                  </p>
                )}
              </form>
            </section>
            <OrderTimeline status={data.status} />
          </>
        ) : (
          <>
            {/* Summary Header Card */}
            <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7 shadow-sm space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-100 pb-5">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-lg sm:text-xl font-extrabold text-navy-900 bg-slate-100 px-3 py-1 rounded-xl border border-slate-200">
                      {data.code}
                    </span>
                    {data.order?.orderNo && (
                      <span className="font-mono text-xs font-bold text-emerald-800 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                        Sipariş: {data.order.orderNo}
                      </span>
                    )}
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-bold ${
                        data.status === "TEST_FAILED"
                          ? "bg-rose-100 text-rose-800"
                          : data.status === "DELIVERED" ||
                              data.status === "TEST_PASSED" ||
                              data.status === "SHIPPED_TO_CUSTOMER"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-orange-100 text-orange-800"
                      }`}
                    >
                      {statusLabel}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">
                    Oluşturma:{" "}
                    {new Date(data.createdAt).toLocaleString("tr-TR")} • Son
                    Güncelleme:{" "}
                    {new Date(data.updatedAt).toLocaleString("tr-TR")}
                  </p>
                </div>

                {/* Primary Contextual Action CTAs */}
                <div className="flex flex-wrap items-center gap-3">
                  {data.status === "OFFER_SENT" && data.paymentToken && (
                    <Link
                      href={`/teklif/${data.paymentToken}`}
                      className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-extrabold shadow-md transition-colors"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>Teklifi İncele &amp; Güvenli Ödeme Yap</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}

                  {data.order?.certificateCode && (
                    <Link
                      href={`/sertifika/${data.order.certificateCode}`}
                      className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold shadow-md transition-colors"
                    >
                      <Award className="w-4 h-4" />
                      <span>QR Test &amp; Garanti Sertifikasını Görüntüle</span>
                      <ArrowRight className="w-4 h-4" />
                    </Link>
                  )}
                </div>
                {/* 14 gün iade hakkı */}
                {data.status === "DELIVERED" && !returnDone && (
                  <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4">
                    <p className="text-sm font-bold text-navy-900">
                      14 gün içinde koşulsuz iade hakkınız var
                    </p>
                    <p className="mt-1 text-xs text-slate-600">
                      {data.order?.returnDeadlineAt
                        ? `Son iade tarihi: ${new Date(
                            data.order.returnDeadlineAt
                          ).toLocaleDateString("tr-TR")}.`
                        : "Teslimattan itibaren 14 gün içinde iade talebi oluşturabilirsiniz."}{" "}
                      İade kargo kodu SMS ile iletilir.
                    </p>
                    <label
                      htmlFor="return-reason"
                      className="mt-3 block text-xs font-semibold text-slate-700"
                    >
                      İade nedeni (opsiyonel)
                    </label>
                    <textarea
                      id="return-reason"
                      value={returnReason}
                      onChange={(e) => setReturnReason(e.target.value)}
                      maxLength={500}
                      rows={2}
                      placeholder="Örn. parça aracıma uymadı"
                      className="mt-1 w-full rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm text-navy-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30"
                    />
                    {returnError && (
                      <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                        {returnError}
                      </p>
                    )}
                    <button
                      type="button"
                      onClick={handleReturnRequest}
                      disabled={returnSubmitting}
                      className="mt-2 inline-flex items-center gap-2 rounded-lg bg-amber-600 px-4 py-2.5 text-xs font-bold text-white transition-[background-color,transform] duration-150 hover:bg-amber-700 active:scale-[0.97] disabled:opacity-50"
                    >
                      {returnSubmitting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <RefreshCw className="h-4 w-4" />
                      )}
                      <span>
                        {returnSubmitting
                          ? "İade talebi gönderiliyor..."
                          : "İade Talebi Oluştur"}
                      </span>
                    </button>
                  </div>
                )}

                {data.status === "RETURN_REQUESTED" && (
                  <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50 p-4">
                    <p className="text-sm font-bold text-sky-900">
                      İade talebiniz alındı
                    </p>
                    <p className="mt-1 text-xs text-sky-800">
                      İade kargo kodu SMS ile gönderilecek. Parçayı 14 gün içinde
                      kargoya vermeniz yeterli.
                    </p>
                  </div>
                )}
              </div>

              {/* Part & VIN Details Grid (Zero supplier identity or purchase price) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-orange-500" />
                    <span>Parça / Beyin Kodu</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-navy-900">
                    {data.partCode || "Şaseden Tespit Ediliyor"}
                  </div>
                  <div className="text-xs text-slate-500 mt-0.5">
                    {getCategoryLabel(data.category)}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <CarFront className="w-3.5 h-3.5 text-navy-900" />
                    <span>Araç Marka &amp; Şase (VIN)</span>
                  </div>
                  <div className="mt-1 text-sm font-extrabold text-navy-900">
                    {data.brand || "Belirleniyor"}
                  </div>
                  <div className="font-mono text-xs text-slate-600 mt-0.5 truncate">
                    {data.vin || "VIN girilmedi"}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Müşteri Teklifi &amp; Güvence</span>
                  </div>
                  <div className="mt-1 text-base font-extrabold text-navy-900">
                    {data.customerOfferPrice != null
                      ? "Fiyat SMS ile İletildi"
                      : "Fiyat Hazırlanıyor"}
                  </div>
                  <div className="text-xs text-emerald-700 font-medium mt-0.5">
                    {data.order?.paymentStatus === "ESCROW_HELD"
                      ? "Güvence Hesabında Korunuyor"
                      : data.order?.paymentStatus === "RELEASED"
                        ? "Ödeme Tamamlandı"
                        : "Telefonunuza SMS ile bildirilir"}
                  </div>
                </div>

                <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                  <div className="text-[11px] font-bold text-slate-500 uppercase flex items-center gap-1.5">
                    <ReceiptText className="w-3.5 h-3.5 text-orange-500" />
                    <span>Resmi E-Fatura &amp; İade Hakkı</span>
                  </div>
                  <div className="mt-1 font-mono text-sm font-extrabold text-navy-900">
                    {data.order?.invoiceNo || "Test Sonrası Kesilecek"}
                  </div>
                  <div className="text-xs text-slate-600 mt-0.5">
                    {data.order?.returnDeadlineAt
                      ? `14 Gün İade Son: ${new Date(
                          data.order.returnDeadlineAt
                        ).toLocaleDateString("tr-TR")}`
                      : "14 Gün Koşulsuz İade Garantisi"}
                  </div>
                </div>
              </div>
            </section>

            {/* Tedarikçi gerçek parça görseli */}
            {data.photos && data.photos.length > 0 && (
              <section className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-7">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-base font-extrabold text-navy-900">
                    Gerçek Parça Görseli
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-700">
                    Tedarikçi tarafından yüklendi
                  </span>
                </div>
                <PhotoGallery
                  photos={data.photos}
                  alt={`${data.partCode ?? data.code} gerçek parça fotoğrafı`}
                />
              </section>
            )}

            {/* 8-Step Visual Stepper */}
            <OrderTimeline status={data.status} />

            {/* Standardized Outbound Cargo Card (when shipped to customer) */}
            {data.order?.outboundCargoCode && (
              <section className="bg-white rounded-2xl border-2 border-emerald-400 p-5 sm:p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-start gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                    <Truck className="w-6 h-6" />
                  </div>
                  <div className="space-y-1">
                    <h3 className="text-base sm:text-lg font-extrabold text-navy-900">
                      Kargo Kodu:{" "}
                      <span className="font-mono text-orange-600">
                        {data.order.outboundCargoCode}
                      </span>
                    </h3>
                    <p className="text-xs sm:text-sm text-slate-600">
                      Takip Numarası:{" "}
                      <strong className="font-mono text-navy-900">
                        {data.order.outboundTrackingNo || "-"}
                      </strong>
                    </p>
                  </div>
                </div>

                {data.order.certificateCode && (
                  <Link
                    href={`/sertifika/${data.order.certificateCode}`}
                    className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs sm:text-sm font-bold shrink-0 transition-colors"
                  >
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                    <span>Test Sertifikasını Aç</span>
                  </Link>
                )}
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
