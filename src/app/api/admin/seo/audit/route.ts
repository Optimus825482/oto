import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { getGrowthToolSettings } from "@/lib/settings";

export const dynamic = "force-dynamic";

const AUDIT_PATHS = ["/", "/takip", "/tedarikci-basvuru", "/b2b-bayi", "/giris"];
const USER_AGENT = "OtoBeyinSEOAudit/1.0";
const FETCH_TIMEOUT_MS = 10000;
const PAGESPEED_TIMEOUT_MS = 20000;

interface SeoCheck {
  id: string;
  label: string;
  ok: boolean;
  detail: string;
}

interface PageAudit {
  url: string;
  status: number;
  checks: SeoCheck[];
}

interface SeoIssue {
  url: string;
  id: string;
  label: string;
  detail: string;
}

interface PageSpeedResult {
  performanceScore: number | null;
  lcp: string | null;
  cls: string | null;
  tbt: string | null;
}

function findTag(html: string, re: RegExp): string | null {
  const match = html.match(re);
  return match ? match[0] : null;
}

function attr(tag: string | null, name: string): string {
  if (!tag) return "";
  const match = tag.match(
    new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i")
  );
  return (match?.[1] ?? match?.[2] ?? "").trim();
}

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&nbsp;/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function metaContent(html: string, key: "name" | "property", value: string): string {
  const tag = findTag(
    html,
    new RegExp(`<meta\\b[^>]*\\b${key}\\s*=\\s*["']${value}["'][^>]*>`, "i")
  );
  return attr(tag, "content");
}

function robotsNoindex(html: string): boolean {
  const tags = html.match(/<meta\b[^>]*\bname\s*=\s*["']robots["'][^>]*>/gi) ?? [];
  return tags.some((tag) => /noindex/i.test(attr(tag, "content")));
}

function buildChecks(html: string, httpStatus: number): SeoCheck[] {
  const titleTag = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleTag ? decodeEntities(titleTag[1]) : "";
  const description = decodeEntities(metaContent(html, "name", "description"));
  const canonical = attr(
    findTag(html, /<link\b[^>]*\brel\s*=\s*["'][^"']*canonical[^"']*["'][^>]*>/i),
    "href"
  );
  const ogTitle = metaContent(html, "property", "og:title");
  const ogImage = metaContent(html, "property", "og:image");
  const h1Count = (html.match(/<h1\b[^>]*>/gi) ?? []).length;
  const hasJsonLd =
    /<script\b[^>]*\btype\s*=\s*["']application\/ld\+json["'][^>]*>/i.test(html);
  const noindex = robotsNoindex(html);
  const htmlBytes = new TextEncoder().encode(html).length;

  const titleOk = title.length >= 15 && title.length <= 65;
  const descOk = description.length >= 50 && description.length <= 160;

  return [
    {
      id: "status",
      label: "HTTP 200",
      ok: httpStatus === 200,
      detail: `HTTP ${httpStatus}`,
    },
    {
      id: "title",
      label: "Title (15-65 karakter)",
      ok: titleOk,
      detail: !title
        ? "Title etiketi bulunamadı."
        : `${title.length} karakter: ${title}`,
    },
    {
      id: "description",
      label: "Meta description (50-160)",
      ok: descOk,
      detail: !description
        ? "Meta description bulunamadı."
        : `${description.length} karakter: ${description}`,
    },
    {
      id: "h1",
      label: "Tek H1",
      ok: h1Count === 1,
      detail: `${h1Count} adet H1 bulundu (tam 1 olmalı).`,
    },
    {
      id: "canonical",
      label: "Canonical",
      ok: Boolean(canonical),
      detail: canonical || "Canonical bağlantısı bulunamadı.",
    },
    {
      id: "og-title",
      label: "OG title",
      ok: Boolean(ogTitle),
      detail: ogTitle || "og:title etiketi bulunamadı.",
    },
    {
      id: "og-image",
      label: "OG image",
      ok: Boolean(ogImage),
      detail: ogImage || "og:image etiketi bulunamadı.",
    },
    {
      id: "jsonld",
      label: "JSON-LD",
      ok: hasJsonLd,
      detail: hasJsonLd
        ? "application/ld+json yapısal verisi var."
        : "JSON-LD yapısal verisi bulunamadı.",
    },
    {
      id: "noindex",
      label: "Noindex yok",
      ok: !noindex,
      detail: noindex
        ? "robots meta etiketi noindex içeriyor."
        : "noindex meta etiketi yok.",
    },
    {
      id: "size",
      label: "HTML > 5 KB",
      ok: htmlBytes > 5 * 1024,
      detail: `${(htmlBytes / 1024).toFixed(1)} KB`,
    },
  ];
}

function failedChecks(detail: string): SeoCheck[] {
  return [
    { id: "status", label: "HTTP 200", ok: false, detail },
    { id: "title", label: "Title (15-65 karakter)", ok: false, detail },
    { id: "description", label: "Meta description (50-160)", ok: false, detail },
    { id: "h1", label: "Tek H1", ok: false, detail },
    { id: "canonical", label: "Canonical", ok: false, detail },
    { id: "og-title", label: "OG title", ok: false, detail },
    { id: "og-image", label: "OG image", ok: false, detail },
    { id: "jsonld", label: "JSON-LD", ok: false, detail },
    { id: "noindex", label: "Noindex yok", ok: false, detail },
    { id: "size", label: "HTML > 5 KB", ok: false, detail },
  ];
}

async function auditPage(baseUrl: string, path: string): Promise<PageAudit> {
  const url = `${baseUrl}${path}`;
  try {
    const res = await fetch(url, {
      headers: { "user-agent": USER_AGENT },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      cache: "no-store",
    });
    const html = await res.text();
    return { url, status: res.status, checks: buildChecks(html, res.status) };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Sayfa yüklenemedi.";
    return {
      url,
      status: 0,
      checks: failedChecks(`Sayfa yüklenemedi: ${message}`),
    };
  }
}

async function fetchPageSpeed(
  apiKey: string,
  targetUrl: string
): Promise<PageSpeedResult> {
  const endpoint = new URL(
    "https://www.googleapis.com/pagespeedonline/v5/runPagespeed"
  );
  endpoint.searchParams.set("url", targetUrl);
  endpoint.searchParams.set("strategy", "mobile");
  endpoint.searchParams.set("key", apiKey);

  const res = await fetch(endpoint, {
    signal: AbortSignal.timeout(PAGESPEED_TIMEOUT_MS),
    cache: "no-store",
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(
      data?.error?.message || `PageSpeed API HTTP ${res.status} döndü.`
    );
  }

  const lighthouse = data?.lighthouseResult;
  const audits = lighthouse?.audits ?? {};
  const score = lighthouse?.categories?.performance?.score;
  const metric = (id: string): string | null =>
    typeof audits?.[id]?.displayValue === "string"
      ? audits[id].displayValue
      : null;

  return {
    performanceScore:
      typeof score === "number" ? Math.round(score * 100) : null,
    lcp: metric("largest-contentful-paint"),
    cls: metric("cumulative-layout-shift"),
    tbt: metric("total-blocking-time"),
  };
}

export async function POST() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const baseUrl = (
    process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const homeUrl = `${baseUrl}/`;

  const growthPromise = getGrowthToolSettings();
  const pagesPromise = Promise.all(
    AUDIT_PATHS.map((path) => auditPage(baseUrl, path))
  );
  const growth = await growthPromise;

  const pagespeedPromise: Promise<{
    result: PageSpeedResult | null;
    error: string | null;
  }> = growth.pagespeedApiKey
    ? fetchPageSpeed(growth.pagespeedApiKey, homeUrl)
        .then((result) => ({ result, error: null }))
        .catch((error: unknown) => ({
          result: null,
          error:
            error instanceof Error
              ? error.message
              : "PageSpeed analizi alınamadı.",
        }))
    : Promise.resolve({
        result: null,
        error: "PageSpeed API anahtarı tanımlı değil.",
      });

  const [pages, pagespeedData] = await Promise.all([
    pagesPromise,
    pagespeedPromise,
  ]);
  const pagespeed = pagespeedData.result;
  const pagespeedError = pagespeedData.error;

  const issues: SeoIssue[] = pages.flatMap((page) =>
    page.checks
      .filter((check) => !check.ok)
      .map((check) => ({
        url: page.url,
        id: check.id,
        label: check.label,
        detail: check.detail,
      }))
  );

  const totalChecks = pages.reduce((sum, page) => sum + page.checks.length, 0);
  const passedChecks = pages.reduce(
    (sum, page) => sum + page.checks.filter((check) => check.ok).length,
    0
  );
  const score =
    totalChecks > 0 ? Math.round((passedChecks / totalChecks) * 100) : 0;

  return NextResponse.json({
    auditedAt: new Date().toISOString(),
    baseUrl,
    score,
    totalChecks,
    passedChecks,
    pages,
    issues,
    pagespeed,
    pagespeedError,
    pagespeedConfigured: Boolean(growth.pagespeedApiKey),
    pagespeedTarget: homeUrl,
  });
}
