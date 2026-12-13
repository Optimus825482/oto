import crypto from "node:crypto";
import { getIntegrationSettings, type IntegrationSettingsDTO } from "@/lib/settings";

/**
 * Kargo adaptörü.
 *
 * Sağlayıcı, Admin > Entegrasyonlar ekranındaki `cargoProvider`
 * ("sandbox" | "yurtici" | "aras"), `cargoApiKey` (web servis kullanıcı adı)
 * ve `cargoApiSecret` (web servis şifresi) alanlarından seçilir. Kullanıcı
 * adı/şifre yoksa SANDBOX sağlayıcı kullanılır: takip numaraları "SBX" ile
 * başlar, kargo firmasına hiçbir gönderi bildirilmez ve sonuçta
 * `isSandbox: true` + `warning` döner.
 *
 * Yurtiçi ve Aras adaptörleri firmaların kurumsal SOAP web servislerine
 * göre hazırlanmış iskeletlerdir; alan eşlemeleri, firma ile imzalanan
 * entegrasyon sözleşmesindeki dokümana göre canlıya çıkmadan önce
 * test ortamında doğrulanmalıdır. Uç noktalar CARGO_API_URL /
 * CARGO_TRACKING_API_URL ile değiştirilebilir (test ortamı için).
 */

export type CargoDirection = "INBOUND_TO_HUB" | "OUTBOUND_TO_CUSTOMER";

export const SANDBOX_TRACKING_PREFIX = "SBX";

export const PACKAGING_STANDARD: Record<CargoDirection, string> = {
  OUTBOUND_TO_CUSTOMER:
    "Anti-Statik ESD Poşet + Darbe Emici Markalı Kutu + Güvenlik Mühürü",
  INBOUND_TO_HUB: "Tedarikçi → OtoBeyinPazari Test Merkezi Sevk Kodu",
};

export interface CargoParty {
  name: string;
  phone: string;
  address: string;
  city?: string | null;
  district?: string | null;
}

export interface CreateShipmentInput {
  direction: CargoDirection;
  orderNo: string;
  /** Bizim tarafımızdaki benzersiz gönderi anahtarı (Yurtiçi cargoKey / Aras IntegrationCode) */
  referenceCode: string;
  sender: CargoParty;
  receiver: CargoParty;
  pieceCount?: number;
  desi?: number;
}

export interface CargoShipment {
  carrier: string;
  provider: string;
  cargoCode: string;
  trackingNo: string;
  direction: CargoDirection;
  packagingStandard: string;
  isSandbox: boolean;
  warning: string | null;
}

/** Geriye dönük uyumluluk: eski ad. */
export type CargoLabelResult = Omit<CargoShipment, "provider" | "isSandbox" | "warning"> &
  Partial<Pick<CargoShipment, "provider" | "isSandbox" | "warning">>;

export type TrackingStatus =
  | "CREATED"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "RETURNED"
  | "CANCELLED"
  | "UNKNOWN";

export interface TrackingEvent {
  date: string | null;
  location: string | null;
  description: string;
}

export interface TrackingInfo {
  carrier: string;
  provider: string;
  trackingNo: string;
  status: TrackingStatus;
  statusText: string;
  events: TrackingEvent[];
  isSandbox: boolean;
  warning: string | null;
}

export interface CancelResult {
  cancelled: boolean;
  message: string;
}

export interface CargoProvider {
  readonly name: string;
  readonly carrier: string;
  readonly isSandbox: boolean;
  /** Sandbox'a düşüldüyse kullanıcıya gösterilecek açıklama */
  readonly warning: string | null;
  createShipment(input: CreateShipmentInput): Promise<CargoShipment>;
  getTracking(trackingNo: string): Promise<TrackingInfo>;
  cancel(trackingNo: string): Promise<CancelResult>;
}

export class CargoProviderError extends Error {
  constructor(message: string, readonly httpStatus?: number) {
    super(message);
    this.name = "CargoProviderError";
  }
}

// ---------------------------------------------------------------------------
// Yardımcılar
// ---------------------------------------------------------------------------

export function isSandboxTrackingNo(trackingNo: string | null | undefined): boolean {
  return Boolean(trackingNo && trackingNo.startsWith(SANDBOX_TRACKING_PREFIX));
}

/** Gönderi referans kodu: OBP-TESLIM-XXXXXX / OBP-MERKEZ-XXXXXX */
export function createReferenceCode(direction: CargoDirection): string {
  const rand = crypto.randomBytes(3).toString("hex").toUpperCase();
  const prefix = direction === "INBOUND_TO_HUB" ? "OBP-MERKEZ" : "OBP-TESLIM";
  return `${prefix}-${rand}`;
}

/**
 * Serbest metin adresten il/ilçe tahmini: "… Kadıköy / İstanbul" veya
 * "…, Kadıköy, İstanbul" biçimlerinde son iki parça.
 */
export function guessCityDistrict(address: string): { city: string | null; district: string | null } {
  const parts = address
    .split(/[\/,\n]/)
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length < 2) return { city: null, district: null };
  return { city: parts[parts.length - 1], district: parts[parts.length - 2] };
}

export function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** SOAP yanıtından ilk eşleşen etiketin metnini alır (namespace önekini yok sayar). */
export function xmlTag(xml: string, tag: string): string | null {
  const match = xml.match(new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`));
  return match ? match[1].trim() : null;
}

export function xmlTags(xml: string, tag: string): string[] {
  const re = new RegExp(`<(?:\\w+:)?${tag}\\b[^>]*>([\\s\\S]*?)</(?:\\w+:)?${tag}>`, "g");
  return Array.from(xml.matchAll(re), (m) => m[1].trim());
}

async function postSoap(
  fetchImpl: typeof fetch,
  url: string,
  soapAction: string,
  body: string,
  carrier: string
): Promise<string> {
  const envelope = `<?xml version="1.0" encoding="utf-8"?><soapenv:Envelope xmlns:soapenv="http://schemas.xmlsoap.org/soap/envelope/"><soapenv:Body>${body}</soapenv:Body></soapenv:Envelope>`;
  let res: Response;
  try {
    res = await fetchImpl(url, {
      method: "POST",
      headers: { "Content-Type": "text/xml; charset=utf-8", SOAPAction: soapAction },
      body: envelope,
      signal: AbortSignal.timeout(15000),
    });
  } catch (err) {
    throw new CargoProviderError(
      `${carrier} servisine ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`
    );
  }
  const text = await res.text();
  if (!res.ok) {
    const fault = xmlTag(text, "faultstring") ?? `HTTP ${res.status}`;
    throw new CargoProviderError(`${carrier} servisi hata döndü: ${fault}`, res.status);
  }
  return text;
}

// ---------------------------------------------------------------------------
// Sandbox
// ---------------------------------------------------------------------------

export function createSandboxCargoProvider(warning: string | null = null): CargoProvider {
  const carrier = "SANDBOX (kargo entegrasyonu yapılandırılmadı)";
  return {
    name: "sandbox",
    carrier,
    isSandbox: true,
    warning,
    async createShipment(input) {
      const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
      console.warn(`[KARGO SANDBOX] ${input.orderNo} için gönderi kargo firmasına bildirilmedi.`);
      return {
        carrier,
        provider: "sandbox",
        cargoCode: input.referenceCode,
        trackingNo: `${SANDBOX_TRACKING_PREFIX}${Date.now().toString().slice(-8)}${rand}`,
        direction: input.direction,
        packagingStandard: PACKAGING_STANDARD[input.direction],
        isSandbox: true,
        warning,
      };
    },
    async getTracking(trackingNo) {
      return {
        carrier,
        provider: "sandbox",
        trackingNo,
        status: "UNKNOWN",
        statusText: "SANDBOX: Bu gönderi gerçek bir kargo firmasına iletilmedi; takip bilgisi yok.",
        events: [],
        isSandbox: true,
        warning,
      };
    },
    async cancel() {
      return { cancelled: true, message: "SANDBOX: gönderi yalnızca yerel olarak iptal edildi." };
    },
  };
}

// ---------------------------------------------------------------------------
// Yurtiçi Kargo (KOPS Web Services — ShippingOrderDispatcherServices)
// ---------------------------------------------------------------------------

export const YURTICI_DEFAULT_URL =
  "https://ws.yurticikargo.com/KOPSWebServices/ShippingOrderDispatcherServices";

function mapYurticiStatus(code: string | null, text: string | null): TrackingStatus {
  const t = (text ?? "").toLocaleLowerCase("tr");
  if (code === "5" || t.includes("teslim edildi")) return "DELIVERED";
  if (code === "6" || t.includes("iptal")) return "CANCELLED";
  if (code === "7" || t.includes("iade")) return "RETURNED";
  if (t.includes("dağıtım")) return "OUT_FOR_DELIVERY";
  if (code === "0" || t.includes("işlem görmemiş") || t.includes("henüz")) return "CREATED";
  if (code === "1" || t.includes("yolda") || t.includes("transfer")) return "IN_TRANSIT";
  return "UNKNOWN";
}

export function createYurticiProvider(options: {
  username: string;
  password: string;
  url?: string;
  fetchImpl?: typeof fetch;
}): CargoProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = options.url || YURTICI_DEFAULT_URL;
  const carrier = "Yurtiçi Kargo";
  const auth = `<wsUserName>${xmlEscape(options.username)}</wsUserName><wsPassword>${xmlEscape(
    options.password
  )}</wsPassword><userLanguage>TR</userLanguage>`;

  return {
    name: "yurtici",
    carrier,
    isSandbox: false,
    warning: null,
    async createShipment(input) {
      const receiverLoc = {
        city: input.receiver.city ?? guessCityDistrict(input.receiver.address).city ?? "",
        district: input.receiver.district ?? guessCityDistrict(input.receiver.address).district ?? "",
      };
      const body = `<ship:createShipment xmlns:ship="http://yurticikargo.com.tr/ShippingOrderDispatcherServices">${auth}<ShippingOrderVO><cargoKey>${xmlEscape(
        input.referenceCode
      )}</cargoKey><invoiceKey>${xmlEscape(input.orderNo)}</invoiceKey><senderCustName>${xmlEscape(
        input.sender.name
      )}</senderCustName><senderAddress>${xmlEscape(input.sender.address)}</senderAddress><senderPhone1>${xmlEscape(
        input.sender.phone
      )}</senderPhone1><receiverCustName>${xmlEscape(
        input.receiver.name
      )}</receiverCustName><receiverAddress>${xmlEscape(input.receiver.address)}</receiverAddress><cityName>${xmlEscape(
        receiverLoc.city
      )}</cityName><townName>${xmlEscape(receiverLoc.district)}</townName><receiverPhone1>${xmlEscape(
        input.receiver.phone
      )}</receiverPhone1><cargoCount>${input.pieceCount ?? 1}</cargoCount>${
        input.desi ? `<desi>${input.desi}</desi>` : ""
      }</ShippingOrderVO></ship:createShipment>`;
      const xml = await postSoap(fetchImpl, url, "createShipment", body, carrier);
      const outFlag = xmlTag(xml, "outFlag");
      if (outFlag === null || outFlag !== "0") {
        throw new CargoProviderError(
          `Yurtiçi gönderiyi reddetti: ${xmlTag(xml, "errMessage") ?? xmlTag(xml, "outResult") ?? (outFlag ?? "yanıt ayrıştırılamadı")}`
        );
      }
      // Yurtiçi'de sorgu anahtarı cargoKey'dir; fiziksel kabulden sonra docId/takip no atanır.
      return {
        carrier,
        provider: "yurtici",
        cargoCode: input.referenceCode,
        trackingNo: input.referenceCode,
        direction: input.direction,
        packagingStandard: PACKAGING_STANDARD[input.direction],
        isSandbox: false,
        warning: null,
      };
    },
    async getTracking(trackingNo) {
      const body = `<ship:queryShipment xmlns:ship="http://yurticikargo.com.tr/ShippingOrderDispatcherServices">${auth}<keys>${xmlEscape(
        trackingNo
      )}</keys><keyType>0</keyType><addHistoricalData>true</addHistoricalData><onlyTracking>false</onlyTracking></ship:queryShipment>`;
      const xml = await postSoap(fetchImpl, url, "queryShipment", body, carrier);
      const code = xmlTag(xml, "operationCode");
      const text = xmlTag(xml, "operationMessage") ?? xmlTag(xml, "operationStatus");
      const events = xmlTags(xml, "invDocCargoVOArray").map((item) => ({
        date: [xmlTag(item, "eventDate"), xmlTag(item, "eventTime")].filter(Boolean).join(" ") || null,
        location: xmlTag(item, "unitName") ?? xmlTag(item, "cityName"),
        description: xmlTag(item, "eventName") ?? "",
      }));
      return {
        carrier,
        provider: "yurtici",
        trackingNo,
        status: mapYurticiStatus(code, text),
        statusText: text ?? "Durum bilgisi alınamadı.",
        events,
        isSandbox: false,
        warning: null,
      };
    },
    async cancel(trackingNo) {
      const body = `<ship:cancelShipment xmlns:ship="http://yurticikargo.com.tr/ShippingOrderDispatcherServices">${auth}<cargoKeys>${xmlEscape(
        trackingNo
      )}</cargoKeys></ship:cancelShipment>`;
      const xml = await postSoap(fetchImpl, url, "cancelShipment", body, carrier);
      const outFlag = xmlTag(xml, "outFlag");
      const ok = outFlag === null || outFlag === "0";
      return {
        cancelled: ok,
        message: ok ? "Yurtiçi gönderisi iptal edildi." : xmlTag(xml, "outResult") ?? "İptal edilemedi.",
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Aras Kargo (Customer Web Service — SetOrder / CancelDispatch / GetQueryJSON)
// ---------------------------------------------------------------------------

export const ARAS_DEFAULT_URL = "https://customerws.araskargo.com.tr/arascargoservice.asmx";
export const ARAS_DEFAULT_TRACKING_URL =
  "https://customerservices.araskargo.com.tr/ArasCargoCustomerIntegrationService/ArasCargoIntegrationService.svc";

export function createArasProvider(options: {
  username: string;
  password: string;
  url?: string;
  trackingUrl?: string;
  fetchImpl?: typeof fetch;
}): CargoProvider {
  const fetchImpl = options.fetchImpl ?? fetch;
  const url = options.url || ARAS_DEFAULT_URL;
  const trackingUrl = options.trackingUrl || ARAS_DEFAULT_TRACKING_URL;
  const carrier = "Aras Kargo";
  const ns = "http://tempuri.org/";
  const user = xmlEscape(options.username);
  const pass = xmlEscape(options.password);

  return {
    name: "aras",
    carrier,
    isSandbox: false,
    warning: null,
    async createShipment(input) {
      const loc = {
        city: input.receiver.city ?? guessCityDistrict(input.receiver.address).city ?? "",
        district: input.receiver.district ?? guessCityDistrict(input.receiver.address).district ?? "",
      };
      const body = `<SetOrder xmlns="${ns}"><orderInfo><Order><UserName>${user}</UserName><Password>${pass}</Password><TradingWaybillNumber>${xmlEscape(
        input.orderNo
      )}</TradingWaybillNumber><InvoiceNumber>${xmlEscape(input.orderNo)}</InvoiceNumber><IntegrationCode>${xmlEscape(
        input.referenceCode
      )}</IntegrationCode><SenderName>${xmlEscape(input.sender.name)}</SenderName><SenderAddress>${xmlEscape(
        input.sender.address
      )}</SenderAddress><SenderPhone1>${xmlEscape(input.sender.phone)}</SenderPhone1><ReceiverName>${xmlEscape(input.receiver.name)}</ReceiverName><ReceiverAddress>${xmlEscape(
        input.receiver.address
      )}</ReceiverAddress><ReceiverPhone1>${xmlEscape(input.receiver.phone)}</ReceiverPhone1><ReceiverCityName>${xmlEscape(
        loc.city
      )}</ReceiverCityName><ReceiverTownName>${xmlEscape(loc.district)}</ReceiverTownName><PieceCount>${
        input.pieceCount ?? 1
      }</PieceCount></Order></orderInfo><userName>${user}</userName><password>${pass}</password></SetOrder>`;
      const xml = await postSoap(fetchImpl, url, `${ns}SetOrder`, body, carrier);
      const resultCode = xmlTag(xml, "ResultCode");
      if (resultCode === null || resultCode !== "0") {
        throw new CargoProviderError(
          `Aras gönderiyi reddetti: ${xmlTag(xml, "ResultMessage") ?? (resultCode ?? "yanıt ayrıştırılamadı")}`
        );
      }
      return {
        carrier,
        provider: "aras",
        cargoCode: input.referenceCode,
        // Aras'ta entegrasyon kodu ile sorgulanır; kargo takip no kabulde atanır.
        trackingNo: input.referenceCode,
        direction: input.direction,
        packagingStandard: PACKAGING_STANDARD[input.direction],
        isSandbox: false,
        warning: null,
      };
    },
    async getTracking(trackingNo) {
      const loginInfo = xmlEscape(
        `<LoginInfo><UserName>${options.username}</UserName><Password>${options.password}</Password><CustomerCode>${options.username}</CustomerCode></LoginInfo>`
      );
      const queryInfo = xmlEscape(
        `<QueryInfo><QueryType>1</QueryType><IntegrationCode>${trackingNo}</IntegrationCode></QueryInfo>`
      );
      const body = `<GetQueryJSON xmlns="${ns}"><loginInfo>${loginInfo}</loginInfo><queryInfo>${queryInfo}</queryInfo></GetQueryJSON>`;
      const xml = await postSoap(fetchImpl, trackingUrl, `${ns}IArasCargoIntegrationService/GetQueryJSON`, body, carrier);
      const raw = xmlTag(xml, "GetQueryJSONResult") ?? "";
      let rows: Record<string, unknown>[] = [];
      try {
        const parsed = JSON.parse(raw.replace(/&quot;/g, '"').replace(/&amp;/g, "&")) as unknown;
        const list = (parsed as { QueryResult?: { Cargo?: unknown } })?.QueryResult?.Cargo;
        rows = Array.isArray(list) ? (list as Record<string, unknown>[]) : list ? [list as Record<string, unknown>] : [];
      } catch {
        rows = [];
      }
      const first = rows[0] ?? {};
      const statusText = String(first["DURUMU"] ?? first["DURUM"] ?? "Durum bilgisi alınamadı.");
      const t = statusText.toLocaleLowerCase("tr");
      const status: TrackingStatus = t.includes("teslim edildi")
        ? "DELIVERED"
        : t.includes("iade")
          ? "RETURNED"
          : t.includes("iptal")
            ? "CANCELLED"
            : t.includes("dağıtım")
              ? "OUT_FOR_DELIVERY"
              : rows.length
                ? "IN_TRANSIT"
                : "UNKNOWN";
      return {
        carrier,
        provider: "aras",
        trackingNo,
        status,
        statusText,
        events: rows.map((row) => ({
          date: row["ISLEM_TARIHI"] ? String(row["ISLEM_TARIHI"]) : null,
          location: row["BIRIM"] ? String(row["BIRIM"]) : null,
          description: String(row["DURUMU"] ?? row["ISLEM"] ?? ""),
        })),
        isSandbox: false,
        warning: null,
      };
    },
    async cancel(trackingNo) {
      const body = `<CancelDispatch xmlns="${ns}"><userName>${user}</userName><password>${pass}</password><integrationCode>${xmlEscape(
        trackingNo
      )}</integrationCode></CancelDispatch>`;
      const xml = await postSoap(fetchImpl, url, `${ns}CancelDispatch`, body, carrier);
      const resultCode = xmlTag(xml, "ResultCode");
      const ok = resultCode === null || resultCode === "0";
      return {
        cancelled: ok,
        message: ok ? "Aras gönderisi iptal edildi." : xmlTag(xml, "ResultMessage") ?? "İptal edilemedi.",
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Seçim
// ---------------------------------------------------------------------------

export function createCargoProvider(
  settings: Pick<IntegrationSettingsDTO, "cargoProvider" | "cargoApiKey" | "cargoApiSecret">,
  env: NodeJS.ProcessEnv = process.env,
  fetchImpl?: typeof fetch
): CargoProvider {
  const name = (settings.cargoProvider || "sandbox").trim().toLowerCase();
  const username = (settings.cargoApiKey || env.CARGO_API_KEY || "").trim();
  const password = (settings.cargoApiSecret || env.CARGO_API_SECRET || "").trim();

  if (name === "yurtici" || name === "aras") {
    if (!username || !password) {
      const label = name === "yurtici" ? "Yurtiçi Kargo" : "Aras Kargo";
      console.warn(`[KARGO] ${label} seçili ancak API kullanıcı adı/şifresi eksik; sandbox kullanılıyor.`);
      return createSandboxCargoProvider(
        `${label} seçili ancak kargo API anahtarı/şifresi girilmedi. Gönderi kargo firmasına İLETİLMEDİ (SANDBOX).`
      );
    }
    return name === "yurtici"
      ? createYurticiProvider({ username, password, url: env.CARGO_API_URL, fetchImpl })
      : createArasProvider({
          username,
          password,
          url: env.CARGO_API_URL,
          trackingUrl: env.CARGO_TRACKING_API_URL,
          fetchImpl,
        });
  }

  if (name !== "sandbox") {
    console.warn(`[KARGO] Bilinmeyen kargo sağlayıcısı "${name}"; sandbox kullanılıyor.`);
  }
  return createSandboxCargoProvider(
    "Kargo entegrasyonu yapılandırılmadı (SANDBOX). Gönderi kargo firmasına İLETİLMEDİ; takip numarası gerçek değildir."
  );
}

export async function getCargoProvider(): Promise<CargoProvider> {
  return createCargoProvider(await getIntegrationSettings());
}

/** Takip sorgusu: sandbox numaraları her zaman sandbox sağlayıcıya gider. */
export async function getTrackingFor(trackingNo: string): Promise<TrackingInfo> {
  if (isSandboxTrackingNo(trackingNo)) {
    return createSandboxCargoProvider(
      "Bu gönderi SANDBOX modunda oluşturuldu; kargo firmasında kaydı yoktur."
    ).getTracking(trackingNo);
  }
  const provider = await getCargoProvider();
  return provider.getTracking(trackingNo);
}

/**
 * Ödeme anında (transaction içinde, ağ çağrısı yapmadan) üretilen iç sevk
 * referansı. Gerçek gönderi, tedarikçi "Merkeze Sevk Et" dediğinde
 * `CargoProvider.createShipment` ile bu referans koduyla açılır; buradaki
 * trackingNo yalnızca geçici bir yer tutucudur.
 */
export function generateCargoLabel(direction: CargoDirection, _orderNo: string): CargoLabelResult {
  const cargoCode = createReferenceCode(direction);
  return {
    carrier: "Anlaşmalı Kargo (sevk bekliyor)",
    cargoCode,
    trackingNo: cargoCode,
    direction,
    packagingStandard: PACKAGING_STANDARD[direction],
  };
}
