"use client";
import { useEffect, useState } from "react";
import { DEFAULT_COMPANY_INFO, type CompanyInfo } from "@/lib/company-info";
import { fetchPublicSettingsPayload } from "@/lib/public-settings-client";

export function useCompanyInfo(): CompanyInfo {
  const [info, setInfo] = useState<CompanyInfo>(DEFAULT_COMPANY_INFO);
  useEffect(() => {
    let active = true;
    // Aynı sayfadaki diğer bileşenlerle paylaşılan, 60 sn önbellekli istek.
    fetchPublicSettingsPayload()
      .then((data) => {
        if (active && data?.company) setInfo(data.company);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return info;
}
