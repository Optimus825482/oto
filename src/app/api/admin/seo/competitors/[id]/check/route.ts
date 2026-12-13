import dns from "node:dns/promises";
import net from "node:net";
import { NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getGrowthToolSettings } from "@/lib/settings";

function isPrivateOrLocalIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const norm = ip.toLowerCase();
    if (norm === "::1" || norm === "::") return true;
    if (norm.startsWith("fc") || norm.startsWith("fd")) return true;
    if (norm.startsWith("fe80:")) return true;
    if (norm.startsWith("::ffff:")) {
      return isPrivateOrLocalIp(norm.slice(7));
    }
    return false;
  }
  return true;
}

async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const url = new URL(rawUrl);
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("Yalnızca http veya https adresleri denetlenebilir.");
  }
  const hostname = url.hostname.toLowerCase();
  if (hostname === "localhost" || hostname.endsWith(".local")) {
    throw new Error("Yerel ağ adreslerine istek yapılamaz.");
  }
  if (net.isIP(hostname)) {
    if (isPrivateOrLocalIp(hostname)) {
      throw new Error("Özel/yerel IP adreslerine istek yapılamaz.");
    }
    return url;
  }
  const records = await dns.lookup(hostname, { all: true });
  if (records.length === 0 || records.some((r) => isPrivateOrLocalIp(r.address))) {
    throw new Error("Rakip domain adresi güvenli olmayan bir IP'ye çözümleniyor.");
  }
  return url;
}

export const dynamic = "force-dynamic";

interface SnapshotChange {
  field: "title" | "description";
  from: string | null;
  to: string | null;
}

interface PageSpeedResult {
  performanceScore: number | null;
  lcp: number | null;
  cls: number | null;
}

interface RankResult {
  keyword: string;
  position: number | null;
}

interface CompetitorSnapshot {
  title: string | null;
  description: string | null;
  h1Count: number;
  canonical: string | null;
  ogTitle: string | null;
  ogImage: string | null;
  hasJsonLd: boolean;
  htmlBytes: number;
  wordCount: number;
  status: number;
  checkedAt: string;
  changes: SnapshotChange[];
  pagespeed: PageSpeedResult | null;
  ranks: RankResult[] | null;
}

interface PageSpeedResponse {
  lighthouseResult?: {
    categories?: { performance?: { score?: number | null } };
    audits?: Record<string, { numericValue?: number } | undefined>;
  };
}

interface SerpResponse {
  organic_results?: {
    position?: number;
    link?: string;
  }[];
}

function decodeEntities(input: string): string {
  return input
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;/g, "'")
    .replace(/&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

function collapse(input: string): string {
  return decodeEntities(input).replace(/\s+/g, " ").trim();
}

function metaContent(html: string, name: string): string | null {
  const patterns = [
    new RegExp(
      `<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`,
      "i"
    ),
    new RegExp(
      `<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`,
      "i"
    ),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return collapse(match[1]);
  }
  return null;
}

function linkHref(html: string, rel: string): string | null {
  const patterns = [
    new RegExp(`<link[^>]+rel=["']${rel}["'][^>]*href=["']([^"']+)["']`, "i"),
    new RegExp(`<link[^>]+href=["']([^"']+)["'][^>]*rel=["']${rel}["']`, "i"),
  ];
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match) return match[1].trim();
  }
  return null;
}

function textOf(html: string): string {
  const withoutScripts = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  return collapse(withoutScripts);
}

function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./i, "").toLowerCase();
  } catch {
    return "";
  }
}

async function fetchPageSpeed(
  domain: string,
  apiKey: string
): Promise<PageSpeedResult | null> {
  try {
    const url = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(
      domain
    )}&strategy=mobile&key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(25000) });
    if (!res.ok) return null;

    const data = (await res.json()) as PageSpeedResponse;
    const score = data.lighthouseResult?.categories?.performance?.score;
    const audits = data.lighthouseResult?.audits;
    const lcp = audits?.["largest-contentful-paint"]?.numericValue;
    const cls = audits?.["cumulative-layout-shift"]?.numericValue;

    return {
      performanceScore:
        typeof score === "number" ? Math.round(score * 100) : null,
      lcp: typeof lcp === "number" ? Math.round(lcp) : null,
      cls: typeof cls === "number" ? Math.round(cls * 1000) / 1000 : null,
    };
  } catch {
    return null;
  }
}

async function fetchRank(
  keyword: string,
  competitorHost: string,
  apiKey: string
): Promise<RankResult> {
  try {
    const url = `https://serpapi.com/search.json?engine=google&q=${encodeURIComponent(
      keyword
    )}&gl=tr&hl=tr&num=20&api_key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(20000) });
    if (!res.ok) return { keyword, position: null };

    const data = (await res.json()) as SerpResponse;
    const results = Array.isArray(data.organic_results)
      ? data.organic_results
      : [];
    const index = results.findIndex(
      (result) => result.link && hostOf(result.link) === competitorHost
    );
    if (index < 0) return { keyword, position: null };

    const position = results[index]?.position;
    return {
      keyword,
      position: typeof position === "number" ? position : index + 1,
    };
  } catch {
    return { keyword, position: null };
  }
}

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const competitor = await prisma.seoCompetitor.findUnique({ where: { id } });
  if (!competitor) {
    return NextResponse.json({ error: "Rakip bulunamadı." }, { status: 404 });
  }

  let targetUrl: URL;
  try {
    targetUrl = await assertSafeExternalUrl(competitor.domain);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Geçersiz veya güvensiz rakip adresi." },
      { status: 400 }
    );
  }

  let html: string;
  let status: number;
  try {
    const res = await fetch(targetUrl.toString(), {
      headers: { "user-agent": "OtoBeyinSEO/1.0" },
      redirect: "manual",
      signal: AbortSignal.timeout(10000),
    });
    status = res.status;
    html = await res.text();
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error && err.name === "TimeoutError"
            ? "Rakip sitesi 10 saniye içinde yanıt vermedi."
            : "Rakip sitesine ulaşılamadı. Domain adresini kontrol edin.",
      },
      { status: 502 }
    );
  }

  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? collapse(titleMatch[1]) : null;
  const description = metaContent(html, "description");
  const h1Count = (html.match(/<h1\b/gi) ?? []).length;
  const canonical = linkHref(html, "canonical");
  const ogTitle = metaContent(html, "og:title");
  const ogImage = metaContent(html, "og:image");
  const hasJsonLd =
    /<script[^>]+type=["']application\/ld\+json["']/i.test(html);
  const htmlBytes = Buffer.byteLength(html, "utf8");
  const words = textOf(html);
  const wordCount = words.length > 0 ? words.split(" ").length : 0;

  const previous = (competitor.lastSnapshot ??
    null) as unknown as Partial<CompetitorSnapshot> | null;
  const changes: SnapshotChange[] = [];
  if (previous && typeof previous === "object") {
    if ("title" in previous && (previous.title ?? null) !== title) {
      changes.push({ field: "title", from: previous.title ?? null, to: title });
    }
    if (
      "description" in previous &&
      (previous.description ?? null) !== description
    ) {
      changes.push({
        field: "description",
        from: previous.description ?? null,
        to: description,
      });
    }
  }

  const settings = await getGrowthToolSettings();
  const keywordList = competitor.keywords.slice(0, 5);
  const competitorHost = hostOf(competitor.domain);

  const [pagespeed, ranks] = await Promise.all([
    settings.pagespeedApiKey
      ? fetchPageSpeed(competitor.domain, settings.pagespeedApiKey)
      : Promise.resolve(null),
    settings.serpApiKey && keywordList.length > 0 && competitorHost
      ? Promise.all(
          keywordList.map((keyword) =>
            fetchRank(keyword, competitorHost, settings.serpApiKey)
          )
        )
      : Promise.resolve(null),
  ]);

  const snapshot: CompetitorSnapshot = {
    title,
    description,
    h1Count,
    canonical,
    ogTitle,
    ogImage,
    hasJsonLd,
    htmlBytes,
    wordCount,
    status,
    checkedAt: new Date().toISOString(),
    changes,
    pagespeed,
    ranks,
  };

  const updated = await prisma.seoCompetitor.update({
    where: { id },
    data: {
      lastSnapshot: snapshot as unknown as Prisma.InputJsonValue,
      lastCheckedAt: new Date(),
    },
  });

  return NextResponse.json({
    competitor: updated,
    serpConfigured: Boolean(settings.serpApiKey),
  });
}
