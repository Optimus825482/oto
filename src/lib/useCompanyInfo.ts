"use client";
import { useEffect, useState } from "react";
import { DEFAULT_COMPANY_INFO, type CompanyInfo } from "@/lib/company-info";

export function useCompanyInfo(): CompanyInfo {
  const [info, setInfo] = useState(DEFAULT_COMPANY_INFO);
  useEffect(() => {
    let active = true;
    fetch("/api/settings/public", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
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
