import { prisma } from "./db";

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
}

/**
 * Admin panelinden yönetilen entegrasyon ayarları.
 * DB değeri boşsa .env değerine düşer (geriye dönük uyumluluk).
 */
export async function getIntegrationSettings(): Promise<IntegrationSettingsDTO> {
  const env = process.env;
  const fallback: IntegrationSettingsDTO = {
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
  };

  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "default" } });
    if (!row) return fallback;
    return {
      smsProvider: row.smsProvider || fallback.smsProvider,
      netgsmUserCode: row.netgsmUserCode || fallback.netgsmUserCode,
      netgsmPassword: row.netgsmPassword || fallback.netgsmPassword,
      netgsmHeader: row.netgsmHeader || fallback.netgsmHeader,
      whatsappApiUrl: row.whatsappApiUrl || fallback.whatsappApiUrl,
      whatsappApiToken: row.whatsappApiToken || fallback.whatsappApiToken,
      cargoProvider: row.cargoProvider || fallback.cargoProvider,
      cargoApiKey: row.cargoApiKey || fallback.cargoApiKey,
      cargoApiSecret: row.cargoApiSecret || fallback.cargoApiSecret,
      vinApiUrl: row.vinApiUrl || fallback.vinApiUrl,
      vinApiKey: row.vinApiKey || fallback.vinApiKey,
    };
  } catch {
    return fallback;
  }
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
      pagespeedApiKey: row?.pagespeedApiKey || "",
      serpApiKey: row?.serpApiKey || "",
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
