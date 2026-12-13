import { prisma } from "@/lib/db";
import {
  DEFAULT_COMPANY_INFO,
  DEFAULT_COMPANY_TAX_INFO,
  type CompanyAdminInfo,
  type CompanyInfo,
} from "@/lib/company-info";

export async function getCompanyInfo(): Promise<CompanyInfo> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "default" } });
    if (!row) return DEFAULT_COMPANY_INFO;
    const { companyName, companyAddress, companyPhone, companyEmail, workingHours } = row;
    return { companyName, companyAddress, companyPhone, companyEmail, workingHours };
  } catch {
    return DEFAULT_COMPANY_INFO;
  }
}

/**
 * Firma bilgileri + e-fatura satıcı (vergi) bilgileri. Fatura kesiminde
 * kullanılır; DB okunamazsa vergi alanları boş döner ve fatura reddedilir.
 */
export async function getCompanyAdminInfo(): Promise<CompanyAdminInfo> {
  try {
    const row = await prisma.systemSetting.findUnique({ where: { id: "default" } });
    if (!row) return { ...DEFAULT_COMPANY_INFO, ...DEFAULT_COMPANY_TAX_INFO };
    return {
      companyName: row.companyName,
      companyAddress: row.companyAddress,
      companyPhone: row.companyPhone,
      companyEmail: row.companyEmail,
      workingHours: row.workingHours,
      companyLegalTitle: row.companyLegalTitle,
      companyTaxOffice: row.companyTaxOffice,
      companyTaxNumber: row.companyTaxNumber,
    };
  } catch {
    return { ...DEFAULT_COMPANY_INFO, ...DEFAULT_COMPANY_TAX_INFO };
  }
}
