"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * Birinci taraf, çerezsiz istemci analitiği.
 * IP/PII toplanmaz; yalnızca sayfa yolu, tıklama konumu ve oturum kimliği gönderilir.
 */

type EventType =
  | "PAGE_VIEW"
  | "CLICK"
  | "PRODUCT_CLICK"
  | "INQUIRY_START"
  | "INQUIRY_CREATED";

type Device = "mobile" | "tablet" | "desktop";

interface TrackEvent {
  type: EventType;
  path: string;
  sessionId: string;
  label?: string;
  referrerHost?: string;
  device?: Device;
  xPct?: number;
  yPct?: number;
  viewportW?: number;
  viewportH?: number;
}

const ENDPOINT = "/api/analytics/collect";
const SESSION_KEY = "obp_aid";
const FLUSH_INTERVAL_MS = 2000;
const MAX_BATCH = 10;
const MAX_LABEL = 60;
const PAGE_VIEW_DEDUPE_MS = 1000;
const PRODUCT_CLICK_DEDUPE_MS = 1500;
const SKIP_PREFIXES = [
  "/admin",
  "/api",
  "/teklif",
  "/takip",
  "/sertifika",
  "/hesabim",
  "/tedarikci",
  "/odeme",
];

// HMR ve StrictMode yeniden bağlanmalarında kuyruğun tek kalması için modül seviyesinde.
let queue: TrackEvent[] = [];
let flushTimer: ReturnType<typeof setTimeout> | null = null;
let sessionId: string | null = null;
let referrerHost: string | undefined;
let lastPageView: { path: string; at: number } | null = null;
let lastProductClick: { label: string; at: number } | null = null;

function isOptedOut(): boolean {
  if (typeof navigator === "undefined") return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === "1" || nav.globalPrivacyControl === true;
}

function getSessionId(): string {
  if (sessionId) return sessionId;
  try {
    const stored = window.localStorage.getItem(SESSION_KEY);
    if (stored) {
      sessionId = stored;
      return sessionId;
    }
    const fresh = crypto.randomUUID();
    window.localStorage.setItem(SESSION_KEY, fresh);
    sessionId = fresh;
  } catch {
    // localStorage kapalıysa oturum yalnızca bellekte tutulur.
    sessionId = crypto.randomUUID();
  }
  return sessionId;
}

function getReferrerHost(): string | undefined {
  if (referrerHost !== undefined) return referrerHost;
  try {
    if (!document.referrer) return undefined;
    const host = new URL(document.referrer).hostname;
    referrerHost = host && host !== window.location.hostname ? host : undefined;
  } catch {
    referrerHost = undefined;
  }
  return referrerHost;
}

function getDevice(): Device {
  const w = window.innerWidth;
  if (w < 768) return "mobile";
  if (w < 1200) return "tablet";
  return "desktop";
}

function isSkippedPath(path: string): boolean {
  return SKIP_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function trimLabel(text: string | null | undefined): string | undefined {
  if (!text) return undefined;
  const clean = text.replace(/\s+/g, " ").trim();
  return clean ? clean.slice(0, MAX_LABEL) : undefined;
}

function flush(): void {
  if (flushTimer) {
    clearTimeout(flushTimer);
    flushTimer = null;
  }
  if (queue.length === 0) return;
  const events = queue.splice(0, queue.length);
  try {
    void fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events }),
      keepalive: true,
    }).catch(() => {
      // Analitik hatası kullanıcı akışını etkilemez.
    });
  } catch {
    // fetch desteklenmiyorsa sessizce yut.
  }
}

function push(event: Omit<TrackEvent, "sessionId">): void {
  if (isSkippedPath(event.path)) return;
  queue.push({ ...event, sessionId: getSessionId() });
  if (queue.length >= MAX_BATCH) {
    flush();
    return;
  }
  if (!flushTimer) {
    flushTimer = setTimeout(flush, FLUSH_INTERVAL_MS);
  }
}

function trackClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) return;
  const el = target.closest("a,button,[data-track]");
  if (!el) return;

  const label =
    trimLabel(el.getAttribute("data-track")) ||
    trimLabel(el.textContent) ||
    trimLabel(el.getAttribute("aria-label"));

  push({
    type: "CLICK",
    path: window.location.pathname,
    label,
    device: getDevice(),
    xPct: Math.round((event.clientX / window.innerWidth) * 10000) / 100,
    yPct: Math.round((event.clientY / window.innerHeight) * 10000) / 100,
    viewportW: window.innerWidth,
    viewportH: window.innerHeight,
  });
}

function trackProductClick(label: string | undefined): void {
  const clean = trimLabel(label);
  if (!clean) return;
  const now = Date.now();
  if (
    lastProductClick &&
    lastProductClick.label === clean &&
    now - lastProductClick.at < PRODUCT_CLICK_DEDUPE_MS
  ) {
    return;
  }
  lastProductClick = { label: clean, at: now };
  push({ type: "PRODUCT_CLICK", path: window.location.pathname, label: clean });
}

function trackInquiry(type: "INQUIRY_START" | "INQUIRY_CREATED", detail: unknown): void {
  const d = (detail ?? {}) as { label?: string; partCode?: string };
  push({
    type,
    path: window.location.pathname,
    label: trimLabel(d.label) || trimLabel(d.partCode),
  });
}

export function AnalyticsTracker(): null {
  const pathname = usePathname();

  // Sayfa görüntüleme: aynı path için 1 sn içinde tekrar gönderilmez.
  useEffect(() => {
    if (isOptedOut()) return;
    if (!pathname || isSkippedPath(pathname)) return;

    const now = Date.now();
    if (
      lastPageView &&
      lastPageView.path === pathname &&
      now - lastPageView.at < PAGE_VIEW_DEDUPE_MS
    ) {
      return;
    }
    lastPageView = { path: pathname, at: now };

    push({
      type: "PAGE_VIEW",
      path: pathname,
      referrerHost: getReferrerHost(),
      device: getDevice(),
      viewportW: window.innerWidth,
      viewportH: window.innerHeight,
    });
  }, [pathname]);

  // Tıklama ve uygulama içi olay dinleyicileri.
  useEffect(() => {
    if (isOptedOut()) return;

    function onClick(event: MouseEvent) {
      trackClick(event);
    }

    function onPrefill(event: Event) {
      const detail = (event as CustomEvent<{ partCode?: string; note?: string }>).detail;
      trackProductClick(detail?.partCode ?? detail?.note);
    }

    function onProductClick(event: Event) {
      const detail = (event as CustomEvent<{ label?: string }>).detail;
      trackProductClick(detail?.label);
    }

    function onInquiryStart(event: Event) {
      trackInquiry("INQUIRY_START", (event as CustomEvent<unknown>).detail);
    }

    function onInquiryCreated(event: Event) {
      trackInquiry("INQUIRY_CREATED", (event as CustomEvent<unknown>).detail);
    }

    function onVisibilityChange() {
      if (document.visibilityState === "hidden") flush();
    }

    document.addEventListener("click", onClick, { capture: true });
    window.addEventListener("obp:prefill", onPrefill);
    window.addEventListener("obp:product-click", onProductClick);
    window.addEventListener("obp:inquiry-start", onInquiryStart);
    window.addEventListener("obp:inquiry-created", onInquiryCreated);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      document.removeEventListener("click", onClick, { capture: true });
      window.removeEventListener("obp:prefill", onPrefill);
      window.removeEventListener("obp:product-click", onProductClick);
      window.removeEventListener("obp:inquiry-start", onInquiryStart);
      window.removeEventListener("obp:inquiry-created", onInquiryCreated);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      flush();
    };
  }, []);

  return null;
}
