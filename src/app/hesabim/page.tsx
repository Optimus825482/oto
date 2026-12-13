"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Loader2, LogOut, Mail, Phone, User, PackageSearch, CreditCard } from "lucide-react";
import { Header } from "@/components/storefront/Header";
import { INQUIRY_STATUS_LABELS, formatTRY } from "@/types/domain";

interface AccountInquiry {
  code: string;
  status: string;
  partCode: string | null;
  brand: string | null;
  category: string;
  createdAt: string;
  customerOfferPrice: number | null;
  paymentToken: string | null;
  order: null | {
    orderNo: string;
    status: string;
    paymentStatus: string;
    returnDeadlineAt: string | null;
  };
}

interface Overview {
  user: { id: string; fullName: string; email: string; phone: string };
  inquiries: AccountInquiry[];
}

const PAYMENT_LABELS: Record<string, string> = {
  PENDING: "Ödeme Bekleniyor",
  ESCROW_HELD: "Güvence Hesabında",
  RELEASED: "Ödeme Tamamlandı",
  REFUNDED: "İade Edildi",
};

function badgeClass(status: string) {
  if (status === "TEST_FAILED" || status === "CANCELLED" || status === "RETURN_REQUESTED")
    return "bg-rose-50 text-rose-700 border-rose-200";
  if (status === "DELIVERED" || status === "TEST_PASSED" || status === "SHIPPED_TO_CUSTOMER")
    return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (status === "OFFER_SENT") return "bg-orange-50 text-orange-700 border-orange-200";
  return "bg-slate-100 text-slate-700 border-slate-200";
}

export default function HesabimPage() {
  const router = useRouter();
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loggingOut, setLoggingOut] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch("/api/account/overview", { cache: "no-store" });
        if (res.status === 401) {
          router.replace("/giris?next=/hesabim");
          return;
        }
        if (!res.ok) throw new Error();
        const json = (await res.json()) as Overview;
        if (!cancelled) setData(json);
      } catch {
        if (!cancelled) setError("Hesap bilgileri yüklenemedi. Lütfen sayfayı yenileyin.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [router]);

  async function logout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.push("/");
      router.refresh();
    }
  }

  return (
    <div className="min-h-dvh flex flex-col bg-slate-50">
      <Header />
      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {error && (
          <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
            {error}
          </div>
        )}

        {!data && !error && (
          <div className="flex items-center justify-center py-20 text-slate-500 gap-2 text-sm">
            <Loader2 className="w-4 h-4 animate-spin" /> Yükleniyor...
          </div>
        )}

        {data && (
          <>
            <section className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div className="bg-navy-900 px-6 py-4 text-white flex items-center justify-between gap-3">
                <h1 className="text-lg font-bold tracking-tight">Hesabım</h1>
                <button
                  type="button"
                  onClick={logout}
                  disabled={loggingOut}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 hover:bg-white/20 disabled:opacity-60 px-3 py-1.5 text-sm font-medium transition-colors cursor-pointer"
                >
                  {loggingOut ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                  Çıkış yap
                </button>
              </div>
              <dl className="p-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                <div className="flex items-start gap-2.5 min-w-0">
                  <User className="w-4 h-4 mt-0.5 text-orange-500 shrink-0" />
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-500">Ad Soyad</dt>
                    <dd className="font-semibold text-navy-900 break-words">{data.user.fullName}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 min-w-0">
                  <Mail className="w-4 h-4 mt-0.5 text-orange-500 shrink-0" />
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-500">E-posta</dt>
                    <dd className="font-semibold text-navy-900 break-all">{data.user.email}</dd>
                  </div>
                </div>
                <div className="flex items-start gap-2.5 min-w-0">
                  <Phone className="w-4 h-4 mt-0.5 text-orange-500 shrink-0" />
                  <div className="min-w-0">
                    <dt className="text-xs text-slate-500">Telefon</dt>
                    <dd className="font-semibold text-navy-900">{data.user.phone}</dd>
                  </div>
                </div>
              </dl>
            </section>

            <section className="space-y-3">
              <h2 className="text-base font-bold text-navy-900">Taleplerim / Siparişlerim</h2>

              {data.inquiries.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
                  <PackageSearch className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm text-slate-600">Henüz bir talebiniz bulunmuyor.</p>
                  <Link
                    href="/"
                    className="inline-flex items-center rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm py-2.5 px-5 transition-colors"
                  >
                    Parça Talebi Oluştur
                  </Link>
                </div>
              ) : (
                data.inquiries.map((q) => (
                  <article key={q.code} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5 space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-mono text-sm font-bold text-navy-900">{q.code}</div>
                        <div className="text-xs text-slate-500">
                          {[q.partCode, q.brand].filter(Boolean).join(" · ") || q.category}
                        </div>
                      </div>
                      <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badgeClass(q.status)}`}>
                        {INQUIRY_STATUS_LABELS[q.status] ?? q.status}
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-x-5 gap-y-1 text-xs text-slate-600">
                      <span>{new Date(q.createdAt).toLocaleDateString("tr-TR")}</span>
                      {q.customerOfferPrice != null && (
                        <span className="font-semibold text-navy-900">{formatTRY(q.customerOfferPrice)}</span>
                      )}
                      {q.order && (
                        <>
                          <span>Sipariş: <span className="font-mono font-semibold">{q.order.orderNo}</span></span>
                          <span>{PAYMENT_LABELS[q.order.paymentStatus] ?? q.order.paymentStatus}</span>
                        </>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Link
                        href={`/takip/${encodeURIComponent(q.code)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-semibold text-navy-900 hover:bg-slate-50 transition-colors"
                      >
                        <PackageSearch className="w-4 h-4" /> Detay / Takip
                      </Link>
                      {q.paymentToken && !q.order && (
                        <Link
                          href={`/teklif/${q.paymentToken}`}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-orange-500 hover:bg-orange-600 px-3 py-1.5 text-sm font-semibold text-white transition-colors"
                        >
                          <CreditCard className="w-4 h-4" /> Ödemeye git
                        </Link>
                      )}
                    </div>
                  </article>
                ))
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
