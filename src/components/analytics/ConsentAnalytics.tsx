"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Script from "next/script";
import { usePathname } from "next/navigation";

const CONSENT_KEY = "obp_cookie_consent";
type ConsentChoice = "accepted" | "rejected" | null;

const BLOCKED_PREFIXES = [
  "/admin",
  "/tedarikci",
  "/hesabim",
  "/teklif",
  "/odeme",
  "/giris",
  "/kayit",
  "/takip",
  "/sertifika",
  "/api",
];

function isBlockedPath(pathname: string | null): boolean {
  if (!pathname) return false;
  return BLOCKED_PREFIXES.some((prefix) => pathname.startsWith(prefix));
}

export function ConsentAnalytics({
  gaMeasurementId,
  clarityProjectId,
}: {
  gaMeasurementId?: string;
  clarityProjectId?: string;
}) {
  const pathname = usePathname();
  const [consent, setConsent] = useState<ConsentChoice | "loading">("loading");

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(CONSENT_KEY);
      if (saved === "accepted" || saved === "rejected") {
        setConsent(saved);
      } else {
        setConsent(null);
      }
    } catch {
      setConsent("rejected");
    }
  }, []);

  const hasThirdParty = Boolean(gaMeasurementId || clarityProjectId);
  if (!hasThirdParty || isBlockedPath(pathname) || consent === "loading") {
    return null;
  }

  function choose(value: "accepted" | "rejected") {
    setConsent(value);
    try {
      window.localStorage.setItem(CONSENT_KEY, value);
    } catch {
      // localStorage erişimi yoksa yalnızca mevcut oturum için uygula.
    }
  }

  return (
    <>
      {consent === "accepted" && gaMeasurementId && (
        <>
          <Script
            id="ga4-src"
            src={`https://www.googletagmanager.com/gtag/js?id=${gaMeasurementId}`}
            strategy="afterInteractive"
          />
          <Script
            id="ga4-init"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaMeasurementId}');`,
            }}
          />
        </>
      )}
      {consent === "accepted" && clarityProjectId && (
        <Script
          id="ms-clarity"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityProjectId}");`,
          }}
        />
      )}
      {consent === null && (
        <div
          role="dialog"
          aria-label="Çerez tercihi"
          className="fixed inset-x-3 bottom-4 z-50 mx-auto max-w-2xl rounded-2xl border border-slate-200 bg-white/95 p-4 shadow-xl backdrop-blur-sm pb-[max(1rem,env(safe-area-inset-bottom))] sm:inset-x-6"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs leading-relaxed text-slate-700">
              Vitrinde hizmet kalitesini ölçmek için yalnızca onayınızla analiz
              çerezleri kullanıyoruz. Ayrıntılar için{" "}
              <Link
                href="/cerez"
                className="font-semibold text-navy-900 underline underline-offset-2 hover:text-orange-600"
              >
                Çerez Politikası
              </Link>
              .
            </p>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => choose("rejected")}
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-[background-color,transform] duration-150 ease-out hover:bg-slate-50 active:scale-[0.97] motion-reduce:transition-none cursor-pointer"
              >
                Yalnızca Zorunlu
              </button>
              <button
                type="button"
                onClick={() => choose("accepted")}
                className="rounded-xl bg-navy-900 px-3.5 py-2 text-xs font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-navy-800 active:scale-[0.97] motion-reduce:transition-none cursor-pointer"
              >
                Kabul Et
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
