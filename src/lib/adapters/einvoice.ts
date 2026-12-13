import type { InvoiceType, Prisma } from "@prisma/client";
import type { IntegrationSettingsDTO } from "@/lib/settings";
import { roundMoney } from "@/lib/money";
import { createNilveraProvider, createParasutProvider } from "@/lib/adapters/einvoice-providers";

/**
 * E-fatura / e-arşiv adaptörü.
 *
 * - Satıcı (düzenleyen) bilgisi koda gömülü değildir; Firma Bilgileri
 *   ekranından (SystemSetting.companyLegalTitle / companyTaxOffice /
 *   companyTaxNumber / companyAddress) okunur. Eksikse fatura kesilmez.
 * - Fatura numarası rastgele değildir: seri + yıl başına InvoiceSequence
 *   satırında atomik artan sayaçtan alınır (GİB formatı: 3 harf seri +
 *   4 hane yıl + 9 hane sıra = 16 karakter). Sayaç, entegratör çağrısıyla
 *   aynı transaction içinde artar; entegratör hata verirse sayaç geri
 *   alınır, numara boşluğu oluşmaz.
 * - Entegratör Admin > Entegrasyonlar > E-Fatura sekmesinden seçilir; boş
 *   alanlar .env'e (EINVOICE_*, PARASUT_*) düşer (bkz. einvoiceEnv).
 *   Anahtar yoksa SANDBOX sağlayıcı kullanılır: fatura
 *   "TASLAK" seri numarasıyla (TSL…) kaydedilir ve isSandbox=true döner;
 *   GİB'e hiçbir şey iletilmez.
 */

export const DEFAULT_KDV_RATE = 20;
export const SANDBOX_INVOICE_SERIES = "TSL";
export const DEFAULT_INVOICE_SERIES = "OBP";

// ---------------------------------------------------------------------------
// Tipler
// ---------------------------------------------------------------------------

export interface EInvoiceSeller {
  legalTitle: string;
  taxOffice: string;
  taxNumber: string;
  address: string;
  phone: string;
  email: string;
}

export interface EInvoiceBuyer {
  name: string;
  isCorporate: boolean;
  taxNumber: string | null;
  taxOffice: string | null;
  address: string | null;
  phone: string | null;
  email: string | null;
}

export interface EInvoiceDraft {
  orderId?: string;
  invoiceNo: string;
  invoiceType: InvoiceType;
  /** e-Fatura (kayıtlı mükellef) mi, e-Arşiv mi */
  profile: "EFATURA" | "EARSIV";
  issueDate: string;
  orderNo: string;
  currency: "TRY";
  seller: EInvoiceSeller;
  buyer: EInvoiceBuyer;
  lines: {
    description: string;
    quantity: number;
    unitPrice: number;
    kdvRate: number;
    kdvAmount: number;
    lineTotal: number;
  }[];
  kdvRate: number;
  subtotal: number;
  kdvAmount: number;
  totalAmount: number;
}

export interface EInvoiceProviderResult {
  /** Entegratörün döndüğü ETTN / UUID */
  providerRef: string | null;
  /** Entegratör kendi numarasını verdiyse o kullanılır */
  invoiceNo?: string | null;
}

export interface EInvoiceProvider {
  readonly name: string;
  readonly isSandbox: boolean;
  issue(draft: EInvoiceDraft): Promise<EInvoiceProviderResult>;
}

export interface EInvoiceResult {
  invoiceNo: string;
  invoiceType: InvoiceType;
  issuedAt: string;
  issuerTitle: string;
  issuerTaxOffice: string;
  issuerVkn: string;
  kdvRate: number;
  subtotal: number;
  kdvAmount: number;
  totalAmount: number;
  provider: string;
  providerRef: string | null;
  /** true: entegratör yapılandırılmadı, fatura yalnızca TASLAK olarak kaydedildi */
  isSandbox: boolean;
  status: "GONDERILDI" | "TASLAK";
  warning: string | null;
}

export class EInvoiceProviderError extends Error {
  constructor(message: string, readonly httpStatus?: number) {
    super(message);
    this.name = "EInvoiceProviderError";
  }
}

export class EInvoiceConflictError extends Error {
  constructor(message = "Bu siparişin faturası zaten kesilmiş.") {
    super(message);
    this.name = "EInvoiceConflictError";
  }
}

// ---------------------------------------------------------------------------
// Satıcı / alıcı doğrulama
// ---------------------------------------------------------------------------

export interface SellerSource {
  companyLegalTitle: string;
  companyTaxOffice: string;
  companyTaxNumber: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
}

/** 10 hane VKN veya 11 hane TCKN (şahıs şirketi) — yalnızca biçim kontrolü. */
export function isValidTaxNumber(value: string): boolean {
  return /^\d{10}$/.test(value) || /^[1-9]\d{10}$/.test(value);
}

export type SellerValidation =
  | { ok: true; seller: EInvoiceSeller }
  | { ok: false; missing: string[] };

export function validateSeller(source: SellerSource): SellerValidation {
  const legalTitle = source.companyLegalTitle.trim();
  const taxOffice = source.companyTaxOffice.trim();
  const taxNumber = source.companyTaxNumber.replace(/\s/g, "");
  const address = source.companyAddress.trim();
  const missing: string[] = [];
  if (legalTitle.length < 3) missing.push("Ticari Unvan");
  if (taxOffice.length < 2) missing.push("Vergi Dairesi");
  if (!isValidTaxNumber(taxNumber)) missing.push("VKN/TCKN (10 veya 11 hane)");
  if (address.length < 5) missing.push("Adres");
  if (missing.length) return { ok: false, missing };
  return {
    ok: true,
    seller: {
      legalTitle,
      taxOffice,
      taxNumber,
      address,
      phone: source.companyPhone.trim(),
      email: source.companyEmail.trim(),
    },
  };
}

function pickString(record: Record<string, unknown> | null, ...keys: string[]): string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = record[key];
    if (typeof value === "string" && value.trim()) return value.trim();
  }
  return null;
}

export type BuyerValidation =
  | { ok: true; buyer: EInvoiceBuyer }
  | { ok: false; error: string };

/** Sipariş + ödeme sırasında alınan vergi bilgisinden alıcıyı kurar. */
export function buildBuyer(input: {
  invoiceType: InvoiceType;
  taxInfoJson: unknown;
  customerName: string | null;
  customerPhone: string | null;
  customerEmail: string | null;
  deliveryAddress: string | null;
}): BuyerValidation {
  const taxInfo =
    input.taxInfoJson && typeof input.taxInfoJson === "object" && !Array.isArray(input.taxInfoJson)
      ? (input.taxInfoJson as Record<string, unknown>)
      : null;
  const isCorporate = input.invoiceType === "CORPORATE";
  const companyTitle = pickString(taxInfo, "companyTitle", "title");
  const taxNumber = pickString(taxInfo, "taxNumber", "vkn", "tckn")?.replace(/\s/g, "") ?? null;
  const taxOffice = pickString(taxInfo, "taxOffice");

  if (isCorporate) {
    if (!companyTitle || !taxNumber || !isValidTaxNumber(taxNumber)) {
      return {
        ok: false,
        error: "Kurumsal fatura için müşterinin firma unvanı ve geçerli VKN/TCKN bilgisi eksik.",
      };
    }
  }

  return {
    ok: true,
    buyer: {
      name: (isCorporate ? companyTitle : input.customerName?.trim()) || "Nihai Tüketici",
      isCorporate,
      taxNumber: taxNumber && isValidTaxNumber(taxNumber) ? taxNumber : null,
      taxOffice,
      address: input.deliveryAddress?.trim() || null,
      phone: input.customerPhone?.trim() || null,
      email: input.customerEmail?.trim() || null,
    },
  };
}

// ---------------------------------------------------------------------------
// Tutar ve numara
// ---------------------------------------------------------------------------

/** KDV dahil toplamdan matrah ve KDV'yi ayırır. */
export function computeInvoiceAmounts(totalAmount: number, kdvRate = DEFAULT_KDV_RATE) {
  const total = roundMoney(totalAmount);
  const subtotal = roundMoney(total / (1 + kdvRate / 100));
  const kdvAmount = roundMoney(total - subtotal);
  return { subtotal, kdvAmount, totalAmount: total, kdvRate };
}

/** GİB biçimi: SERİ(3) + YIL(4) + SIRA(9) → "OBP2026000000001" */
export function formatInvoiceNo(series: string, year: number, sequence: number): string {
  if (!/^[A-Z0-9]{3}$/.test(series)) {
    throw new Error(`Geçersiz fatura serisi: "${series}" (3 büyük harf/rakam olmalı).`);
  }
  if (!Number.isInteger(sequence) || sequence < 1 || sequence > 999_999_999) {
    throw new Error(`Geçersiz fatura sıra numarası: ${sequence}`);
  }
  return `${series}${year}${String(sequence).padStart(9, "0")}`;
}

export function invoiceSeriesFor(isSandbox: boolean, env: NodeJS.ProcessEnv = process.env): string {
  if (isSandbox) return SANDBOX_INVOICE_SERIES;
  const series = (env.EINVOICE_SERIES || DEFAULT_INVOICE_SERIES).trim().toUpperCase();
  if (series === SANDBOX_INVOICE_SERIES) {
    throw new Error(`"${SANDBOX_INVOICE_SERIES}" serisi taslak faturalara ayrılmıştır.`);
  }
  return series;
}

/** Fatura tarihi/yılı Türkiye saatine göre belirlenir. */
export function istanbulYear(date: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Istanbul", year: "numeric" }).format(date)
  );
}

type SequenceTx = Pick<Prisma.TransactionClient, "invoiceSequence">;

/**
 * Seri+yıl sayacını atomik olarak bir artırır ve yeni numarayı döner.
 * Postgres'te tek benzersiz alanlı upsert ON CONFLICT DO UPDATE olarak
 * çalışır; satır kilidi transaction bitene kadar tutulur → eşzamanlı iki
 * istek aynı numarayı alamaz ve transaction geri alınırsa sayaç da geri alınır.
 */
export async function allocateInvoiceNumber(
  tx: SequenceTx,
  series: string,
  year: number
): Promise<string> {
  const id = `${series}-${year}`;
  const row = await tx.invoiceSequence.upsert({
    where: { id },
    create: { id, lastValue: 1 },
    update: { lastValue: { increment: 1 } },
  });
  return formatInvoiceNo(series, year, row.lastValue);
}

// ---------------------------------------------------------------------------
// Sağlayıcılar
// ---------------------------------------------------------------------------

export function createSandboxEInvoiceProvider(): EInvoiceProvider {
  return {
    name: "sandbox",
    isSandbox: true,
    async issue(draft) {
      console.warn(
        `[E-FATURA SANDBOX] ${draft.invoiceNo} TASLAK olarak kaydedildi; GİB'e iletilmedi.`
      );
      return { providerRef: null };
    },
  };
}

/**
 * Genel REST entegratör iskeleti. Özel entegratörlerin (Uyumsoft, Logo,
 * İzibiz, QNB eFinans vb.) çoğu UBL-TR belgesini kendi REST/SOAP katmanıyla
 * alır; bu adaptör sipariş verisini JSON olarak `POST {apiUrl}/invoices`
 * adresine gönderir. Seçilen entegratörün sözleşmesine göre `toPayload`
 * eşlemesi ve yanıt alanları uyarlanmalıdır.
 */
export function createGenericRestEInvoiceProvider(options: {
  name: string;
  apiUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}): EInvoiceProvider {
  const doFetch = options.fetchImpl ?? fetch;
  const baseUrl = options.apiUrl.replace(/\/+$/, "");
  return {
    name: options.name,
    isSandbox: false,
    async issue(draft) {
      let res: Response;
      try {
        res = await doFetch(`${baseUrl}/invoices`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            Authorization: `Bearer ${options.apiKey}`,
            "Idempotency-Key": draft.invoiceNo,
          },
          body: JSON.stringify(draft),
          signal: AbortSignal.timeout(options.timeoutMs ?? 15000),
        });
      } catch (err) {
        throw new EInvoiceProviderError(
          `E-fatura entegratörüne ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`
        );
      }
      const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
      if (!res.ok) {
        const detail = pickString(data, "message", "error", "detail") ?? `HTTP ${res.status}`;
        throw new EInvoiceProviderError(`E-fatura entegratörü faturayı reddetti: ${detail}`, res.status);
      }
      return {
        providerRef: pickString(data, "uuid", "ettn", "id"),
        invoiceNo: pickString(data, "invoiceNo", "invoiceNumber"),
      };
    },
  };
}

export interface ResolvedEInvoiceProvider {
  provider: EInvoiceProvider;
  /** Sandbox'a düşüldüyse kullanıcıya gösterilecek açıklama */
  warning: string | null;
}

const EINVOICE_ENV_KEYS = {
  einvoiceProvider: "EINVOICE_PROVIDER",
  einvoiceApiUrl: "EINVOICE_API_URL",
  einvoiceApiKey: "EINVOICE_API_KEY",
  einvoiceSeries: "EINVOICE_SERIES",
  einvoiceSellerCity: "EINVOICE_SELLER_CITY",
  einvoiceSellerDistrict: "EINVOICE_SELLER_DISTRICT",
  parasutClientId: "PARASUT_CLIENT_ID",
  parasutClientSecret: "PARASUT_CLIENT_SECRET",
  parasutUsername: "PARASUT_USERNAME",
  parasutPassword: "PARASUT_PASSWORD",
  parasutCompanyId: "PARASUT_COMPANY_ID",
} as const satisfies Partial<Record<keyof IntegrationSettingsDTO, string>>;

/** Admin ayarlarını (DB, yoksa .env) adaptörün okuduğu env biçimine çevirir. */
export function einvoiceEnv(
  settings: Pick<IntegrationSettingsDTO, keyof typeof EINVOICE_ENV_KEYS>,
  env: NodeJS.ProcessEnv = process.env
): NodeJS.ProcessEnv {
  const merged: NodeJS.ProcessEnv = { ...env };
  for (const [field, name] of Object.entries(EINVOICE_ENV_KEYS)) {
    merged[name] = settings[field as keyof typeof EINVOICE_ENV_KEYS];
  }
  return merged;
}

const SETTINGS_HINT = "Admin > Entegrasyonlar > E-Fatura sekmesinden tamamlayın.";

export function resolveEInvoiceProvider(
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: typeof fetch
): ResolvedEInvoiceProvider {
  const name = (env.EINVOICE_PROVIDER || "sandbox").trim().toLowerCase();
  const apiUrl = (env.EINVOICE_API_URL || "").trim();
  const apiKey = (env.EINVOICE_API_KEY || "").trim();

  if (name === "sandbox" || name === "") {
    return {
      provider: createSandboxEInvoiceProvider(),
      warning:
        `E-fatura entegratörü yapılandırılmadı (sandbox). Fatura TASLAK olarak kaydedildi, GİB'e iletilmedi. ${SETTINGS_HINT}`,
    };
  }
  const missingEnv = (vars: string[], label: string): ResolvedEInvoiceProvider => {
    console.warn(`[E-FATURA] ${label} seçili ancak ${vars.join("/")} eksik; sandbox kullanılıyor.`);
    return {
      provider: createSandboxEInvoiceProvider(),
      warning: `E-fatura entegratörü ${label} seçili ancak ${vars.join(", ")} eksik. Fatura TASLAK olarak kaydedildi, GİB'e iletilmedi. ${SETTINGS_HINT}`,
    };
  };
  if (name === "nilvera") {
    if (!apiKey) return missingEnv(["EINVOICE_API_KEY"], "Nilvera");
    return {
      provider: createNilveraProvider({
        apiKey,
        baseUrl: apiUrl || "https://api.nilvera.com",
        sellerCity: env.EINVOICE_SELLER_CITY,
        sellerDistrict: env.EINVOICE_SELLER_DISTRICT,
        siteUrl: env.NEXT_PUBLIC_SITE_URL,
        fetchImpl,
      }),
      warning: null,
    };
  }
  if (name === "parasut") {
    const v = {
      clientId: (env.PARASUT_CLIENT_ID || "").trim(),
      clientSecret: (env.PARASUT_CLIENT_SECRET || "").trim(),
      username: (env.PARASUT_USERNAME || "").trim(),
      password: (env.PARASUT_PASSWORD || "").trim(),
      companyId: (env.PARASUT_COMPANY_ID || "").trim(),
    };
    const missing = Object.entries({
      PARASUT_CLIENT_ID: v.clientId,
      PARASUT_CLIENT_SECRET: v.clientSecret,
      PARASUT_USERNAME: v.username,
      PARASUT_PASSWORD: v.password,
      PARASUT_COMPANY_ID: v.companyId,
    })
      .filter(([, val]) => !val)
      .map(([k]) => k);
    if (missing.length) return missingEnv(missing, "Paraşüt");
    return {
      provider: createParasutProvider({ ...v, baseUrl: apiUrl || undefined, siteUrl: env.NEXT_PUBLIC_SITE_URL, fetchImpl }),
      warning: null,
    };
  }
  if (!apiUrl || !apiKey) {
    console.warn(`[E-FATURA] "${name}" seçili ancak EINVOICE_API_URL/EINVOICE_API_KEY eksik; sandbox kullanılıyor.`);
    return {
      provider: createSandboxEInvoiceProvider(),
      warning: `E-fatura entegratörü "${name}" seçili ancak API adresi/anahtarı eksik. Fatura TASLAK olarak kaydedildi, GİB'e iletilmedi. ${SETTINGS_HINT}`,
    };
  }
  return {
    provider: createGenericRestEInvoiceProvider({ name, apiUrl, apiKey, fetchImpl }),
    warning: null,
  };
}

// ---------------------------------------------------------------------------
// Akış
// ---------------------------------------------------------------------------

export function istanbulIsoDate(date: Date): string {
  const fmt = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${fmt.format(date).replace(" ", "T")}+03:00`;
}

export function buildInvoiceDraft(input: {
  orderId?: string;
  invoiceNo: string;
  invoiceType: InvoiceType;
  orderNo: string;
  totalAmount: number;
  seller: EInvoiceSeller;
  buyer: EInvoiceBuyer;
  issueDate?: Date;
  kdvRate?: number;
  lineDescription?: string;
}): EInvoiceDraft {
  const amounts = computeInvoiceAmounts(input.totalAmount, input.kdvRate);
  return {
    ...(input.orderId ? { orderId: input.orderId } : {}),
    invoiceNo: input.invoiceNo,
    invoiceType: input.invoiceType,
    profile: input.buyer.isCorporate ? "EFATURA" : "EARSIV",
    issueDate: istanbulIsoDate(input.issueDate ?? new Date()),
    orderNo: input.orderNo,
    currency: "TRY",
    seller: input.seller,
    buyer: input.buyer,
    lines: [
      {
        description: input.lineDescription ?? `Sipariş ${input.orderNo} — test edilmiş otomotiv elektroniği`,
        quantity: 1,
        unitPrice: amounts.subtotal,
        kdvRate: amounts.kdvRate,
        kdvAmount: amounts.kdvAmount,
        lineTotal: amounts.totalAmount,
      },
    ],
    kdvRate: amounts.kdvRate,
    subtotal: amounts.subtotal,
    kdvAmount: amounts.kdvAmount,
    totalAmount: amounts.totalAmount,
  };
}

type IssueTx = SequenceTx & Pick<Prisma.TransactionClient, "order">;

/**
 * Transaction içinde: numara ayır → entegratöre gönder → siparişe yaz.
 * Sipariş bu arada başka bir istekle faturalandıysa EInvoiceConflictError
 * fırlatır (transaction geri alınır, sayaç artmaz).
 */
export async function issueInvoiceInTransaction(
  tx: IssueTx,
  input: {
    orderId: string;
    orderNo: string;
    invoiceType: InvoiceType;
    totalAmount: number;
    seller: EInvoiceSeller;
    buyer: EInvoiceBuyer;
    provider: EInvoiceProvider;
    warning?: string | null;
    now?: Date;
    env?: NodeJS.ProcessEnv;
  }
): Promise<EInvoiceResult> {
  const now = input.now ?? new Date();
  const series = invoiceSeriesFor(input.provider.isSandbox, input.env);
  const allocatedNo = await allocateInvoiceNumber(tx, series, istanbulYear(now));
  const draft = buildInvoiceDraft({
    orderId: input.orderId,
    invoiceNo: allocatedNo,
    invoiceType: input.invoiceType,
    orderNo: input.orderNo,
    totalAmount: input.totalAmount,
    seller: input.seller,
    buyer: input.buyer,
    issueDate: now,
  });
  const providerResult = await input.provider.issue(draft);
  const invoiceNo = providerResult.invoiceNo || allocatedNo;

  const updated = await tx.order.updateMany({
    where: { id: input.orderId, invoiceNo: null },
    data: {
      invoiceNo,
      invoiceIsSandbox: input.provider.isSandbox,
      invoiceIssuedAt: now,
      invoiceProviderRef: providerResult.providerRef,
    },
  });
  if (updated.count !== 1) throw new EInvoiceConflictError();

  return {
    invoiceNo,
    invoiceType: input.invoiceType,
    issuedAt: draft.issueDate,
    issuerTitle: input.seller.legalTitle,
    issuerTaxOffice: input.seller.taxOffice,
    issuerVkn: input.seller.taxNumber,
    kdvRate: draft.kdvRate,
    subtotal: draft.subtotal,
    kdvAmount: draft.kdvAmount,
    totalAmount: draft.totalAmount,
    provider: input.provider.name,
    providerRef: providerResult.providerRef,
    isSandbox: input.provider.isSandbox,
    status: input.provider.isSandbox ? "TASLAK" : "GONDERILDI",
    warning: input.warning ?? null,
  };
}

export interface EInvoiceDbClient {
  $transaction<T>(
    fn: (tx: IssueTx) => Promise<T>,
    options?: { maxWait?: number; timeout?: number }
  ): Promise<T>;
  order: Pick<Prisma.TransactionClient["order"], "updateMany">;
}

/**
 * E-fatura numarasını kısa bir DB transaction'ında kalıcı olarak ayırır,
 * entegratörü transaction DIŞINDA çağırır ve ardından siparişe yazar.
 * Böylece entegratör zaman aşımında numara geri alınıp başka siparişe verilmez.
 */
export async function issueInvoice(
  db: EInvoiceDbClient,
  input: {
    orderId: string;
    orderNo: string;
    invoiceType: InvoiceType;
    totalAmount: number;
    seller: EInvoiceSeller;
    buyer: EInvoiceBuyer;
    provider: EInvoiceProvider;
    warning?: string | null;
    now?: Date;
    env?: NodeJS.ProcessEnv;
  }
): Promise<EInvoiceResult> {
  const now = input.now ?? new Date();
  const series = invoiceSeriesFor(input.provider.isSandbox, input.env);

  const allocatedNo = await db.$transaction(
    async (tx) => {
      const current = await tx.order.findUnique({
        where: { id: input.orderId },
        select: { invoiceNo: true, invoiceIsSandbox: true, status: true, paymentStatus: true },
      });
      if (!current) {
        throw new EInvoiceConflictError();
      }
      if (current.invoiceNo && (!current.invoiceIsSandbox || input.provider.isSandbox)) {
        throw new EInvoiceConflictError();
      }
      if (current.status === "CANCELLED" || current.paymentStatus === "REFUNDED") {
        throw new EInvoiceConflictError("İptal veya iade edilmiş siparişe e-fatura kesilemez.");
      }
      return allocateInvoiceNumber(tx, series, istanbulYear(now));
    },
    { maxWait: 5_000, timeout: 10_000 }
  );

  const draft = buildInvoiceDraft({
    orderId: input.orderId,
    invoiceNo: allocatedNo,
    invoiceType: input.invoiceType,
    orderNo: input.orderNo,
    totalAmount: input.totalAmount,
    seller: input.seller,
    buyer: input.buyer,
    issueDate: now,
  });

  const providerResult = await input.provider.issue(draft);
  const invoiceNo = providerResult.invoiceNo || allocatedNo;

  const updated = await db.order.updateMany({
    where: {
      id: input.orderId,
      ...(input.provider.isSandbox
        ? { invoiceNo: null }
        : { OR: [{ invoiceNo: null }, { invoiceIsSandbox: true }] }),
    },
    data: {
      invoiceNo,
      invoiceIsSandbox: input.provider.isSandbox,
      invoiceIssuedAt: now,
      invoiceProviderRef: providerResult.providerRef,
    },
  });
  if (updated.count !== 1) throw new EInvoiceConflictError();

  return {
    invoiceNo,
    invoiceType: input.invoiceType,
    issuedAt: draft.issueDate,
    issuerTitle: input.seller.legalTitle,
    issuerTaxOffice: input.seller.taxOffice,
    issuerVkn: input.seller.taxNumber,
    kdvRate: draft.kdvRate,
    subtotal: draft.subtotal,
    kdvAmount: draft.kdvAmount,
    totalAmount: draft.totalAmount,
    provider: input.provider.name,
    providerRef: providerResult.providerRef,
    isSandbox: input.provider.isSandbox,
    status: input.provider.isSandbox ? "TASLAK" : "GONDERILDI",
    warning: input.warning ?? null,
  };
}
