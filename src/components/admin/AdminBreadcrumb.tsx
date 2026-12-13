"use client";

import { Fragment } from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";

export interface AdminBreadcrumbItem {
  label: string;
  href?: string;
}

/**
 * Admin sayfalarının üstünde görünen badge tarzı breadcrumb.
 * Ara adımlar tıklanabilir, son adım mevcut sayfadır.
 */
export function AdminBreadcrumb({ items }: { items: AdminBreadcrumbItem[] }) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5">
      {items.map((item, index) => {
        const isLast = index === items.length - 1;
        return (
          <Fragment key={`${item.label}-${index}`}>
            {index > 0 && (
              <ChevronRight
                className="h-3 w-3 shrink-0 text-slate-300"
                aria-hidden="true"
              />
            )}
            {item.href && !isLast ? (
              <Link
                href={item.href}
                className="inline-flex items-center rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:border-orange-300 hover:text-navy-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40"
              >
                {item.label}
              </Link>
            ) : (
              <span
                className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                  isLast
                    ? "border-navy-900/15 bg-navy-900/5 text-navy-900"
                    : "border-slate-200 bg-slate-50 text-slate-500"
                }`}
              >
                {item.label}
              </span>
            )}
          </Fragment>
        );
      })}
    </nav>
  );
}
