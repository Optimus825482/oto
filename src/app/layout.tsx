import type { Metadata, Viewport } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import Script from "next/script";
import { cache } from "react";
import { headers } from "next/headers";
import { ComingSoon } from "@/components/storefront/ComingSoon";
import { getSessionUser } from "@/lib/auth";
import {
  isMaintenanceMode,
  isPathAllowedInMaintenance,
  MAINTENANCE_BYPASS_ROLES,
} from "@/lib/maintenance";
import { getSiteContent } from "@/lib/site-content";
import { AnalyticsTracker } from "@/components/analytics/AnalyticsTracker";
import { PwaProvider } from "@/components/pwa/PwaProvider";
import { ChunkReloadGuard } from "@/components/pwa/ChunkReloadGuard";
import { BrandSplash } from "@/components/ui/BrandSplash";
import { getGrowthToolSettings, getSeoSettings } from "@/lib/settings";
import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  weight: ["600", "700", "800"],
  display: "swap",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#0A2240",
  interactiveWidget: "resizes-content",
};

const getSeoSettingsCached = cache(getSeoSettings);
const getGrowthToolSettingsCached = cache(getGrowthToolSettings);

export async function generateMetadata(): Promise<Metadata> {
  const seo = await getSeoSettingsCached();

  return {
    metadataBase: new URL(
      process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
    ),
    title: {
      default:
        seo.seoTitle ||
        "OtoBeyinPazari.com — Test Garantili & Merkezi Tedarikli Oto Beyin Platformu",
      template: "%s | OtoBeyinPazari.com",
    },
    description:
      seo.seoDescription ||
      "Türkiye'nin ilk test garantili, merkezi tedarikli, faturalı ve tek tip kargolamalı oto beyin (ECU, TCU, ABS, BCM, Airbag) platformu. 14 gün koşulsuz iade ve güvence hesabı.",
    keywords: seo.seoKeywords
      ? seo.seoKeywords
          .split(",")
          .map((keyword) => keyword.trim())
          .filter(Boolean)
      : undefined,
    verification: seo.searchConsoleVerification
      ? { google: seo.searchConsoleVerification }
      : undefined,
    robots: {
      index: true,
      follow: true,
    },
    openGraph: {
      type: "website",
      siteName: "OtoBeyinPazari.com",
      locale: "tr_TR",
      title:
        "OtoBeyinPazari.com — Test Garantili & Merkezi Tedarikli Oto Beyin Platformu",
      description:
        "Test garantili, merkezi tedarikli, faturalı oto beyin (ECU, TCU, ABS, BCM, Airbag) tedarik platformu. 14 gün koşulsuz iade ve güvence hesabı.",
    },
    twitter: {
      card: "summary_large_image",
      title: "OtoBeyinPazari.com — Test Garantili Oto Beyin Platformu",
      description:
        "Test garantili, merkezi tedarikli, faturalı oto beyin (ECU, TCU, ABS, BCM, Airbag) tedarik platformu.",
    },
    manifest: "/manifest.webmanifest",
    appleWebApp: {
      capable: true,
      statusBarStyle: "black-translucent",
      title: "OtoBeyin",
    },
    icons: {
      icon: [
        { url: "/icons/favicon-32x32.png", sizes: "32x32", type: "image/png" },
        { url: "/icons/icon-192x192.png", sizes: "192x192", type: "image/png" },
        { url: "/icons/icon-512x512.png", sizes: "512x512", type: "image/png" },
      ],
      apple: [
        {
          url: "/icons/apple-touch-icon.png",
          sizes: "180x180",
          type: "image/png",
        },
      ],
    },
  };
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const seo = await getSeoSettingsCached();
  const gaMeasurementId = seo.gaMeasurementId.trim();
  const hasGa = /^G-[A-Z0-9]+$/i.test(gaMeasurementId);
  // Microsoft Clarity (ısı haritası + oturum kaydı + AI görünürlük) — yalnız
  // admin panelinden proje kimliği girildiğinde yüklenir; üçüncü taraf
  // olduğu için gizlilik politikasında belirtilmelidir.
  const growth = await getGrowthToolSettingsCached();
  const clarityProjectId = growth.clarityProjectId.trim();
  const hasClarity = /^[a-z0-9]{6,}$/i.test(clarityProjectId);

  // Bakım modu: vitrin "Kısa bir süre sonra yayındayız" sayfasına döner;
  // admin/giriş/tedarikçi yolları ve personel oturumları etkilenmez.
  let maintenance: { title: string; message: string } | null = null;
  if (await isMaintenanceMode()) {
    const pathname = (await headers()).get("x-pathname") ?? "/";
    if (!isPathAllowedInMaintenance(pathname)) {
      const session = await getSessionUser();
      if (!session || !MAINTENANCE_BYPASS_ROLES.includes(session.role)) {
        const content = await getSiteContent();
        maintenance = {
          title: content["maintenance.title"],
          message: content["maintenance.message"],
        };
      }
    }
  }

  return (
    <html
      lang="tr"
      suppressHydrationWarning
      data-scroll-behavior="smooth"
      className={`${inter.variable} ${jakarta.variable}`}
    >
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__obpDeferredPrompt=e;window.dispatchEvent(new Event('obp-install-ready'));});`,
          }}
        />
      </head>
      <body
        suppressHydrationWarning
        className="min-h-dvh bg-slate-50 text-slate-900 antialiased"
      >
        {hasGa && (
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
        {hasClarity && (
          <Script
            id="ms-clarity"
            strategy="afterInteractive"
            dangerouslySetInnerHTML={{
              __html: `(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);})(window,document,"clarity","script","${clarityProjectId}");`,
            }}
          />
        )}
        <ChunkReloadGuard />
        <PwaProvider>
          <BrandSplash />
          {maintenance ? (
            <ComingSoon title={maintenance.title} message={maintenance.message} />
          ) : (
            children
          )}
        </PwaProvider>
        <AnalyticsTracker />
      </body>
    </html>
  );
}
