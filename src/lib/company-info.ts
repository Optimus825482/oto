export interface CompanyInfo {
  companyName: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  workingHours: string;
}

export const DEFAULT_COMPANY_INFO: CompanyInfo = {
  companyName: "OtoBeyinPazari.com",
  companyAddress: "İkitelli OSB Test & Operasyon Merkezi / İstanbul",
  companyPhone: "0850 300 45 00",
  companyEmail: "",
  workingHours: "Pzt – Cmt: 08:30 – 18:30",
};
