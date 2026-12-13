import { prisma } from "./db";
import {
  decryptSecret,
  encryptSecret,
  isEncryptedSecret,
  isUnchangedSecretInput,
  maskSecret,
} from "./crypto-secrets";

export interface SystemSettingsDTO {
  enableCoreExchange: boolean;
  coreDepositAmount: number;
  enableVinProgramming: boolean;
  vinProgrammingFee: number;
  coreExchangeDescription: string;
  coreExchangeAskInInquiry: boolean;
  vinProgrammingDescription: string;
  vinProgrammingAskInInquiry: boolean;
  enableB2bDealers: boolean;
  b2bDiscountPercent: number;
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettingsDTO = {
  enableCoreExchange: true,
  coreDepositAmount: 1500,
  enableVinProgramming: true,
  vinProgrammingFee: 1500,
  coreExchangeDescription: "",
  coreExchangeAskInInquiry: true,
  vinProgrammingDescription: "",
  vinProgrammingAskInInquiry: true,
  enableB2bDealers: true,
  b2bDiscountPercent: 8,
};

export async function getSystemSettings(): Promise<SystemSettingsDTO> {
  try {
    const existing = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });
    if (!existing) {
      return DEFAULT_SYSTEM_SETTINGS;
    }
    return mapSettings(existing);
  } catch {
    return DEFAULT_SYSTEM_SETTINGS;
  }
}

function mapSettings(existing: {
  enableCoreExchange: boolean;
  coreDepositAmount: number;
  enableVinProgramming: boolean;
  vinProgrammingFee: number;
  coreExchangeDescription: string;
  coreExchangeAskInInquiry: boolean;
  vinProgrammingDescription: string;
  vinProgrammingAskInInquiry: boolean;
  enableB2bDealers: boolean;
  b2bDiscountPercent: number;
}): SystemSettingsDTO {
  return {
    enableCoreExchange: existing.enableCoreExchange,
    coreDepositAmount: existing.coreDepositAmount,
    enableVinProgramming: existing.enableVinProgramming,
    vinProgrammingFee: existing.vinProgrammingFee,
    coreExchangeDescription: existing.coreExchangeDescription,
    coreExchangeAskInInquiry: existing.coreExchangeAskInInquiry,
    vinProgrammingDescription: existing.vinProgrammingDescription,
    vinProgrammingAskInInquiry: existing.vinProgrammingAskInInquiry,
    enableB2bDealers: existing.enableB2bDealers,
    b2bDiscountPercent: existing.b2bDiscountPercent,
  };
}

/**
 * `/api/settings/public` için tek DB okuması: sistem ayarları ve firma
 * bilgileri aynı satırdan döner (önceden iki ayrı sorgu atılıyordu).
 */
export async function getPublicSettingsBundle(): Promise<{
  settings: SystemSettingsDTO;
  company: {
    companyName: string;
    companyAddress: string;
    companyPhone: string;
    companyEmail: string;
    workingHours: string;
  };
}> {
  const fallback = {
    companyName: "OtoBeyinPazari.com",
    companyAddress: "İkitelli OSB Test & Operasyon Merkezi / İstanbul",
    companyPhone: "0850 300 45 00",
    companyEmail: "",
    workingHours: "Pzt – Cmt: 08:30 – 18:30",
  };

  try {
    const row = await prisma.systemSetting.findUnique({
      where: { id: "default" },
    });
    if (!row) {
      return { settings: DEFAULT_SYSTEM_SETTINGS, company: fallback };
    }
    return {
      settings: mapSettings(row),
      company: {
        companyName: row.companyName,
        companyAddress: row.companyAddress,
        companyPhone: row.companyPhone,
        companyEmail: row.companyEmail,
        workingHours: row.workingHours,
      },
    };
  } catch {
    return { settings: DEFAULT_SYSTEM_SETTINGS, company: fallback };
  }
}

export interface IntegrationSettingsDTO {
  smsProvider: string;
  netgsmUserCode: string;
  netgsmPassword: string;
  netgsmHeader: string;
  whatsappApiUrl: string;
  whatsappApiToken: string;
  cargoProvider: string;
  cargoApiKey: string;
  cargoApiSecret: string;
  vinApiUrl: string;
  vinApiKey: string;
  einvoiceProvider: string;
  einvoiceApiUrl: string;
  einvoiceApiKey: string;
  einvoiceSeries: string;
  einvoiceSellerCity: string;
  einvoiceSellerDistrict: string;
  parasutClientId: string;
  parasutClientSecret: string;
  parasutUsername: string;
  parasutPassword: string;
  parasutCompanyId: string;
  /** OEM/parça arama sağlayıcısı: "local" (CatalogPart) veya "sase". */
  oemProvider: string;
  oemApiUrl: string;
  oemApiKey: string;
}

/**
 * DB'de AES-256-GCM ile şifreli saklanan entegrasyon alanları.
 * Okuma (getIntegrationSettings) ve yazma (saveIntegrationSettings) bu modül
 * içinde şeffaftır; çağıranlar düz metin görür/gönderir.
 * Yeni bir gizli alan (ör. e-fatura API anahtarı) eklendiğinde buraya eklenmesi yeterli.
 */
export const SECRET_INTEGRATION_FIELDS = [
  "netgsmPassword",
  "whatsappApiToken",
  "cargoApiKey",
  "cargoApiSecret",
  "vinApiKey",
  "einvoiceApiKey",
  "parasutClientSecret",
  "parasutPassword",
  "oemApiKey",
] as const satisfies readonly (keyof IntegrationSettingsDTO)[];

export type SecretIntegrationField = (typeof SECRET_INTEGRATION_FIELDS)[number];

const SECRET_FIELD_SET: ReadonlySet<string> = new Set(SECRET_INTEGRATION_FIELDS);

export function isSecretIntegrationField(key: string): key is SecretIntegrationField {
  return SECRET_FIELD_SET.has(key);
}

function integrationEnvFallback(): IntegrationSettingsDTO {
  const env = process.env;
  return {
    smsProvider: env.SMS_PROVIDER || "sandbox",
    netgsmUserCode: env.NETGSM_USERCODE || "",
    netgsmPassword: env.NETGSM_PASSWORD || "",
    netgsmHeader: env.NETGSM_HEADER || "",
    whatsappApiUrl: env.WHATSAPP_API_URL || "",
    whatsappApiToken: env.WHATSAPP_API_TOKEN || "",
    cargoProvider: env.CARGO_PROVIDER || "sandbox",
    cargoApiKey: "",
    cargoApiSecret: "",
    vinApiUrl: env.NHTSA_VPIC_URL || "https://vpic.nhtsa.dot.gov/api/vehicles",
    vinApiKey: env.NHTSA_VPIC_API_KEY || "",
    einvoiceProvider: env.EINVOICE_PROVIDER || "sandbox",
    einvoiceApiUrl: env.EINVOICE_API_URL || "",
    einvoiceApiKey: env.EINVOICE_API_KEY || "",
    einvoiceSeries: env.EINVOICE_SERIES || "",
    einvoiceSellerCity: env.EINVOICE_SELLER_CITY || "",
    einvoiceSellerDistrict: env.EINVOICE_SELLER_DISTRICT || "",
    parasutClientId: env.PARASUT_CLIENT_ID || "",
    parasutClientSecret: env.PARASUT_CLIENT_SECRET || "",
    parasutUsername: env.PARASUT_USERNAME || "",
    parasutPassword: env.PARASUT_PASSWORD || "",
    parasutCompanyId: env.PARASUT_COMPANY_ID || "",
    oemProvider: env.OEM_PROVIDER || "local",
    oemApiUrl: env.OEM_API_URL || "",
    oemApiKey: env.OEM_API_KEY || "",
  };
}

type IntegrationRow = Partial<Record<keyof IntegrationSettingsDTO, string | null>>;

/** DB satırını (şifreli) çözülmüş DTO'ya çevirir; boş alanlar .env'e düşer. */
export function resolveIntegrationSettings(
  row: IntegrationRow | null,
  fallback: IntegrationSettingsDTO = integrationEnvFallback()
): IntegrationSettingsDTO {
  if (!row) return fallback;
  const pick = (key: keyof IntegrationSettingsDTO): string => {
    const raw = row[key] || "";
    const value = isSecretIntegrationField(key) ? decryptSecret(raw) : raw;
    return value || fallback[key];
  };
  return {
    smsProvider: pick("smsProvider"),
    netgsmUserCode: pick("netgsmUserCode"),
    netgsmPassword: pick("netgsmPassword"),
    netgsmHeader: pick("netgsmHeader"),
    whatsappApiUrl: pick("whatsappApiUrl"),
    whatsappApiToken: pick("whatsappApiToken"),
    cargoProvider: pick("cargoProvider"),
    cargoApiKey: pick("cargoApiKey"),
    cargoApiSecret: pick("cargoApiSecret"),
    vinApiUrl: pick("vinApiUrl"),
    vinApiKey: pick("vinApiKey"),
    einvoiceProvider: pick("einvoiceProvider"),
    einvoiceApiUrl: pick("einvoiceApiUrl"),
    einvoiceApiKey: pick("einvoiceApiKey"),
    einvoiceSeries: pick("einvoiceSeries"),
    einvoiceSellerCity: pick("einvoiceSellerCity"),
    einvoiceSellerDistrict: pick("einvoiceSellerDistrict"),
    parasutClientId: pick("parasutClientId"),
    parasutClientSecret: pick("parasutClientSecret"),
    parasutUsername: pick("parasutUsername"),
    parasutPassword: pick("parasutPassword"),
    parasutCompanyId: pick("parasutCompanyId"),
    oemProvider: pick("oemProvider"),
    oemApiUrl: pick("oemApiUrl"),
    oemApiKey: pick("oemApiKey"),
  };
}

async function readIntegrationRow(): Promise<IntegrationRow | null> {
  try {
    return await prisma.systemSetting.findUnique({ where: { id: "default" } });
  } catch {
    return null;
  }
}

/**
 * Admin panelinden yönetilen entegrasyon ayarları (sırlar çözülmüş hâlde).
 * DB değeri boşsa .env değerine düşer (geriye dönük uyumluluk).
 * Yalnızca sunucu tarafında, sağlayıcı adaptörlerinde kullanılmalıdır;
 * istemciye dönen yanıtlar için getIntegrationSettingsForAdmin kullanın.
 */
export async function getIntegrationSettings(): Promise<IntegrationSettingsDTO> {
  const row = await readIntegrationRow();
  // Çözme DB try/catch'i dışında: production'da anahtar eksikse hata görünür olsun.
  return resolveIntegrationSettings(row);
}

export interface NotificationSandboxStatus {
  /** true: SMS gerçek sağlayıcıya gitmiyor (sandbox / eksik ayar). */
  sms: boolean;
  /** true: WhatsApp gerçek API'ye gitmiyor. */
  whatsapp: boolean;
}

export function isNetgsmReady(settings: IntegrationSettingsDTO): boolean {
  return Boolean(
    settings.smsProvider === "netgsm" &&
      settings.netgsmUserCode &&
      settings.netgsmPassword &&
      settings.netgsmHeader
  );
}

export function isWhatsAppReady(settings: IntegrationSettingsDTO): boolean {
  return Boolean(settings.whatsappApiUrl && settings.whatsappApiToken);
}

export function getNotificationSandboxStatus(
  settings: IntegrationSettingsDTO
): NotificationSandboxStatus {
  return { sms: !isNetgsmReady(settings), whatsapp: !isWhatsAppReady(settings) };
}

export function maskIntegrationSettings(
  settings: IntegrationSettingsDTO
): IntegrationSettingsDTO {
  const masked = { ...settings };
  for (const key of SECRET_INTEGRATION_FIELDS) {
    masked[key] = maskSecret(settings[key]);
  }
  return masked;
}

export interface AdminIntegrationSettingsView {
  /** Sır alanları maskeli (••••) döner; düz metin asla istemciye gitmez. */
  integrations: IntegrationSettingsDTO;
  secretsConfigured: Record<SecretIntegrationField, boolean>;
  sandbox: NotificationSandboxStatus;
}

export function buildAdminIntegrationView(
  settings: IntegrationSettingsDTO
): AdminIntegrationSettingsView {
  const secretsConfigured = {} as Record<SecretIntegrationField, boolean>;
  for (const key of SECRET_INTEGRATION_FIELDS) {
    secretsConfigured[key] = Boolean(settings[key]);
  }
  return {
    integrations: maskIntegrationSettings(settings),
    secretsConfigured,
    sandbox: getNotificationSandboxStatus(settings),
  };
}

export async function getIntegrationSettingsForAdmin(): Promise<AdminIntegrationSettingsView> {
  return buildAdminIntegrationView(await getIntegrationSettings());
}

export type IntegrationSettingsInput = Partial<IntegrationSettingsDTO>;

/**
 * Admin formundan gelen girdiyi DB güncellemesine çevirir:
 *  - Sır alanı boş veya maske (••••) ise mevcut değer korunur (alan yazılmaz).
 *  - Dolu sır alanları AES-256-GCM ile şifrelenir.
 *  - `clearSecrets` ile açıkça istenen sırlar boşaltılır.
 *  - Mevcut satırda düz metin kalmış eski sırlar da şifrelenmiş hâle getirilir.
 */
export function buildIntegrationUpdate(
  input: IntegrationSettingsInput,
  existingRow: IntegrationRow | null,
  clearSecrets: readonly SecretIntegrationField[] = []
): { data: Partial<Record<keyof IntegrationSettingsDTO, string>>; changedFields: (keyof IntegrationSettingsDTO)[] } {
  const data: Partial<Record<keyof IntegrationSettingsDTO, string>> = {};
  const changedFields: (keyof IntegrationSettingsDTO)[] = [];
  const clear = new Set<string>(clearSecrets);

  for (const [rawKey, value] of Object.entries(input)) {
    const key = rawKey as keyof IntegrationSettingsDTO;
    if (value === undefined) continue;
    if (isSecretIntegrationField(key)) {
      if (clear.has(key)) continue; // aşağıda işlenir
      if (isUnchangedSecretInput(value)) continue;
      const previous = decryptSecret(existingRow?.[key] ?? "");
      data[key] = encryptSecret(value);
      if (previous !== value) changedFields.push(key);
      continue;
    }
    data[key] = value;
    if ((existingRow?.[key] ?? "") !== value) changedFields.push(key);
  }

  for (const key of SECRET_INTEGRATION_FIELDS) {
    if (clear.has(key)) {
      data[key] = "";
      if (existingRow?.[key]) changedFields.push(key);
      continue;
    }
    // Geriye dönük uyumluluk: eski düz metin değerleri kayıt sırasında şifrele.
    const stored = existingRow?.[key];
    if (data[key] === undefined && stored && !isEncryptedSecret(stored)) {
      data[key] = encryptSecret(stored);
    }
  }

  return { data, changedFields };
}

/**
 * Entegrasyon ayarlarını kaydeder (sırlar şifreli). Denetim kaydı için
 * değişen alanların önce/sonra değerlerini (sırlar `[gizli]`) döndürür.
 */
export async function saveIntegrationSettings(
  input: IntegrationSettingsInput,
  options: { clearSecrets?: readonly SecretIntegrationField[] } = {}
): Promise<{
  changedFields: (keyof IntegrationSettingsDTO)[];
  before: Record<string, unknown>;
  after: Record<string, unknown>;
}> {
  const existingRow = await prisma.systemSetting.findUnique({ where: { id: "default" } });
  const { data, changedFields } = buildIntegrationUpdate(
    input,
    existingRow,
    options.clearSecrets ?? []
  );

  if (Object.keys(data).length > 0) {
    await prisma.systemSetting.upsert({
      where: { id: "default" },
      create: { id: "default", ...data },
      update: data,
    });
  }

  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  for (const key of changedFields) {
    if (isSecretIntegrationField(key)) {
      before[key] = existingRow?.[key] ? "[gizli]" : "";
      after[key] = data[key] ? "[gizli: güncellendi]" : "";
    } else {
      before[key] = existingRow?.[key] ?? "";
      after[key] = data[key] ?? "";
    }
  }
  return { changedFields, before, after };
}

export interface SeoSettingsDTO {
  seoTitle: string;
  seoDescription: string;
  seoKeywords: string;
  gaMeasurementId: string;
  searchConsoleVerification: string;
}

export async function getSeoSettings(): Promise<SeoSettingsDTO> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "default" } });
    return {
      seoTitle: row?.seoTitle || "",
      seoDescription: row?.seoDescription || "",
      seoKeywords: row?.seoKeywords || "",
      gaMeasurementId: row?.gaMeasurementId || "",
      searchConsoleVerification: row?.searchConsoleVerification || "",
    };
  } catch {
    return {
      seoTitle: "",
      seoDescription: "",
      seoKeywords: "",
      gaMeasurementId: "",
      searchConsoleVerification: "",
    };
  }
}

export interface GrowthToolSettingsDTO {
  clarityProjectId: string;
  pagespeedApiKey: string;
  serpApiKey: string;
  analyticsRetentionDays: number;
}

/** Analytics & SEO modülünün araç entegrasyonları (admin tarafı). */
export async function getGrowthToolSettings(): Promise<GrowthToolSettingsDTO> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "default" } });
    return {
      clarityProjectId: row?.clarityProjectId || "",
      pagespeedApiKey: decryptSecret(row?.pagespeedApiKey || ""),
      serpApiKey: decryptSecret(row?.serpApiKey || ""),
      analyticsRetentionDays: row?.analyticsRetentionDays ?? 90,
    };
  } catch {
    return {
      clarityProjectId: "",
      pagespeedApiKey: "",
      serpApiKey: "",
      analyticsRetentionDays: 90,
    };
  }
}
