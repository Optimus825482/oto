import { prisma } from "@/lib/db";
import { DEFAULT_COMPANY_INFO, type CompanyInfo } from "@/lib/company-info";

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
