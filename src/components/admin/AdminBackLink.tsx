"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";

/**
 * Admin alt sayfalarının üstünde görünen "geri" bağlantısı.
 * Mobil ve desktop aynı yerleşimi kullanır; dokunma hedefi en az 40px'tir.
 */
export function AdminBackLink({
  href,
  label,
}: {
  href: string;
  label: string;
}) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-10 w-fit items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 shadow-2xs transition-[background-color,color,transform] duration-150 hover:border-slate-300 hover:bg-slate-50 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 active:scale-[0.98]"
    >
      <ArrowLeft className="h-3.5 w-3.5 shrink-0 text-orange-500" />
      <span>{label}</span>
    </Link>
  );
}
