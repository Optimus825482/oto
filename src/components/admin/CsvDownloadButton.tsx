"use client";

import { Download } from "lucide-react";

const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold transition-colors cursor-pointer active:scale-[0.97]";

export type CsvExportType = "orders" | "inquiries" | "expenses" | "supplier-payouts";

/** /api/admin/export/[type] rotasından Excel uyumlu CSV indirir. */
export function CsvDownloadButton({
  type,
  from,
  to,
  label = "CSV indir",
}: {
  type: CsvExportType;
  from?: string;
  to?: string;
  label?: string;
}) {
  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const qs = params.toString();
  return (
    <a
      href={`/api/admin/export/${type}${qs ? `?${qs}` : ""}`}
      download
      className={SECONDARY_BTN}
    >
      <Download className="w-4 h-4 text-orange-500" />
      <span>{label}</span>
    </a>
  );
}
