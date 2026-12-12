"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  PackageSearch,
  RotateCcw,
  Search,
} from "lucide-react";
import { PART_CATEGORIES } from "@/types/domain";

export interface ShowcaseProduct {
  id: string;
  name: string;
  oemCode: string | null;
  brand: string;
  model: string | null;
  category: string;
  description: string | null;
  stockQty: number;
  condition: string;
  imageUrls: string[];
  isFeatured: boolean;
  inStock: boolean;
}

export interface ProductShowcaseProps {
  initialCategory?: string;
  title?: string;
  subtitle?: string;
}

const DEFAULT_TITLE = "Test edilmiş, stokta hazır parçalar";
const DEFAULT_SUBTITLE =
  "Her ürün laboratuvarda test edilir, faturalı ve 14 gün iade garantisiyle gönderilir. Fiyat, talebinize özel olarak tedarikçi ağımızdan çıkarılır.";

/** PlatformSections kategori çiplerinin yaydığı olay. */
const CATEGORY_EVENT = "obp:category";
/** Ürün kartından forma taşınan seçim. */
const PREFILL_EVENT = "obp:prefill";

const PAGE_SIZE = 12;

function categoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

const FILTERS = [
  { code: "ALL", label: "Tümü" },
  ...PART_CATEGORIES.map((c) => ({ code: c.code, label: c.shortLabel })),
];

const BUTTON =
  "inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-sm font-bold transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none motion-reduce:transition-none cursor-pointer";

export function ProductShowcase({
  initialCategory = "ALL",
  title = DEFAULT_TITLE,
  subtitle = DEFAULT_SUBTITLE,
}: ProductShowcaseProps) {
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  const [items, setItems] = useState<ShowcaseProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(timer);
  }, [query]);

  // Üstteki kategori çipleri kendi adasında; seçim olayla taşınır.
  useEffect(() => {
    function onCategory(event: Event) {
      const next = (event as CustomEvent<string>).detail;
      if (typeof next !== "string") return;
      setCategory(next);
      setPage(1);
      document.getElementById("katalog")?.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "auto"
          : "smooth",
        block: "start",
      });
    }
    window.addEventListener(CATEGORY_EVENT, onCategory);
    return () => window.removeEventListener(CATEGORY_EVENT, onCategory);
  }, []);

  function requestQuote(product: ShowcaseProduct) {
    const note = [
      `Ürün: ${product.name}`,
      product.model ? `Uyumlu araç: ${product.model}` : null,
    ]
      .filter(Boolean)
      .join(" — ");

    window.dispatchEvent(
      new CustomEvent(PREFILL_EVENT, {
        detail: {
          category: product.category,
          partCode: product.oemCode ?? product.name,
          note,
        },
      })
    );
    window.dispatchEvent(
      new CustomEvent("obp:product-click", {
        detail: { label: product.oemCode ?? product.name },
      })
    );
    document.getElementById("talep")?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
      block: "start",
    });
  }

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, category]);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({
          limit: String(PAGE_SIZE),
          page: String(page),
        });
        if (debouncedQuery) params.set("q", debouncedQuery);
        if (category && category !== "ALL") params.set("category", category);

        const res = await fetch(`/api/products?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("products-request-failed");

        const data = await res.json();
        setItems(Array.isArray(data.items) ? data.items : []);
        setTotal(typeof data.total === "number" ? data.total : 0);
        setTotalPages(
          typeof data.totalPages === "number" ? Math.max(1, data.totalPages) : 1
        );
      } catch {
        if (controller.signal.aborted) return;
        setItems([]);
        setTotal(0);
        setError(
          "Ürün kataloğu şu an yüklenemedi. Bağlantınızı kontrol edip tekrar deneyiniz."
        );
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [debouncedQuery, category, page, reloadKey]);

  const hasFilters = query.trim().length > 0 || category !== "ALL";

  function resetFilters() {
    setQuery("");
    setCategory("ALL");
  }

  return (
    <section
      id="katalog"
      aria-labelledby="katalog-baslik"
      className="scroll-mt-24 border-b border-slate-200 bg-slate-50"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-20 space-y-6">
        <div className="max-w-xl space-y-2">
          <p className="text-xs font-bold tracking-widest text-orange-700">
            ÜRÜN KATALOĞU
          </p>
          <h2
            id="katalog-baslik"
            className="text-2xl sm:text-3xl font-extrabold text-navy-900 text-balance"
          >
            {title}
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            {subtitle}
          </p>
        </div>

        <div className="space-y-4">
          <div className="max-w-md">
            <label
              htmlFor="product-search"
              className="block text-xs font-bold text-navy-900 uppercase tracking-wide mb-1.5"
            >
              Ürünlerde ara
            </label>
            <div className="relative">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                id="product-search"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ürün adı, OEM kodu veya marka"
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-slate-300 bg-white focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20 outline-none text-sm font-medium text-slate-900 placeholder:text-slate-400"
              />
            </div>
          </div>

          <div
            role="group"
            aria-label="Ürün kategorisi filtresi"
            className="flex flex-wrap gap-2"
          >
            {FILTERS.map((filter) => {
              const active = category === filter.code;
              return (
                <button
                  key={filter.code}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setCategory(filter.code)}
                  className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition-[transform,border-color,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer motion-reduce:transition-none ${
                    active
                      ? "border-navy-900 bg-navy-900 text-white"
                      : "border-slate-300 bg-white text-slate-700 hover:border-orange-400 hover:text-navy-900"
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>
        </div>

        <p
          aria-live="polite"
          className="text-xs font-semibold text-slate-600"
        >
          {loading
            ? "Ürünler yükleniyor..."
            : error
              ? "Sonuçlar alınamadı."
              : `${total} ürün bulundu — sayfa ${page}/${totalPages}`}
        </p>

        {loading ? (
          <div
            aria-hidden="true"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3"
          >
            {Array.from({ length: 6 }).map((_, i) => (
              <div
                key={i}
                className="overflow-hidden rounded-2xl border border-slate-200 bg-white animate-pulse motion-reduce:animate-none"
              >
                <div className="aspect-[4/3] w-full bg-slate-200" />
                <div className="space-y-3 p-5">
                  <div className="h-4 w-20 rounded bg-slate-200" />
                  <div className="h-6 w-3/4 rounded bg-slate-200" />
                  <div className="h-3.5 w-1/2 rounded bg-slate-100" />
                  <div className="h-9 w-full rounded-xl bg-slate-100" />
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center space-y-4">
            <AlertCircle
              className="w-8 h-8 text-rose-500 mx-auto"
              aria-hidden="true"
            />
            <p className="text-sm font-semibold text-rose-800">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className={`${BUTTON} bg-navy-900 text-white`}
            >
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              Tekrar Dene
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-4">
            <PackageSearch
              className="w-8 h-8 text-slate-400 mx-auto"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <p className="text-sm font-bold text-navy-900">
                {hasFilters
                  ? "Bu filtreyle eşleşen ürün bulunamadı"
                  : "Henüz vitrine ürün eklenmedi"}
              </p>
              <p className="text-sm text-slate-600">
                Aradığınız parçayı yukarıdaki talep formundan bize iletin,
                tedarikçi ağımızdan size özel fiyat çıkaralım.
              </p>
            </div>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className={`${BUTTON} border border-slate-300 bg-white text-navy-900`}
              >
                Filtreleri Temizle
              </button>
            )}
          </div>
        ) : (
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((product) => (
              <li key={product.id}>
                <article className="flex h-full flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                  <div className="relative">
                    {product.imageUrls[0] ? (
                      <img
                        src={product.imageUrls[0]}
                        alt={`${product.name} ürün görseli`}
                        loading="lazy"
                        decoding="async"
                        className="aspect-[4/3] w-full object-cover"
                      />
                    ) : (
                      <div
                        aria-hidden="true"
                        className="flex aspect-[4/3] w-full items-center justify-center bg-gradient-to-br from-slate-100 via-slate-50 to-orange-50"
                      >
                        <Cpu className="h-12 w-12 text-slate-300" />
                      </div>
                    )}
                    <div className="absolute left-3 top-3 flex flex-wrap gap-1.5">
                      <span className="rounded-full bg-navy-950/85 px-2.5 py-1 text-[11px] font-bold text-white backdrop-blur">
                        {categoryLabel(product.category)}
                      </span>
                      {product.isFeatured && (
                        <span className="rounded-full bg-orange-500 px-2.5 py-1 text-[11px] font-bold text-white">
                          Öne çıkan
                        </span>
                      )}
                    </div>
                    {product.imageUrls.length > 1 && (
                      <span className="absolute bottom-3 right-3 rounded-md bg-navy-950/80 px-2 py-0.5 text-[11px] font-bold text-white">
                        {product.imageUrls.length} görsel
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col gap-3 p-5">
                    <div className="min-w-0">
                      <h3 className="text-base font-extrabold leading-snug text-navy-900">
                        {product.name}
                      </h3>
                      <p className="mt-1 text-sm font-semibold text-slate-700">
                        {product.brand}
                        {product.model ? ` • ${product.model}` : ""}
                      </p>
                      {product.oemCode && (
                        <p className="mt-1 font-mono text-xs text-slate-500">
                          OEM: {product.oemCode}
                        </p>
                      )}
                    </div>

                    {product.description && (
                      <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">
                        {product.description}
                      </p>
                    )}

                    <div className="mt-auto space-y-3">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        {product.inStock ? (
                          <span className="inline-flex items-center gap-1 text-emerald-700">
                            <CheckCircle2 className="h-4 w-4" />
                            Stokta{product.stockQty > 1 ? ` · ${product.stockQty} adet` : ""}
                          </span>
                        ) : (
                          <span className="text-amber-700">
                            Stokta yok — talep üzerine temin
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => requestQuote(product)}
                        aria-label={`${product.name} için fiyat talep et`}
                        className={`${BUTTON} w-full bg-orange-600 text-white hover:bg-orange-700`}
                      >
                        Fiyat Talep Et
                        <ArrowRight className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}

        {totalPages > 1 && !loading && (
          <nav
            aria-label="Ürün sayfaları"
            className="flex items-center justify-between gap-3 pt-2"
          >
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.max(1, current - 1))
              }
              disabled={page <= 1}
              className={`${BUTTON} border border-slate-300 bg-white text-navy-900`}
            >
              Önceki
            </button>
            <span className="text-xs font-semibold text-slate-600 tabular-nums">
              Sayfa {page} / {totalPages}
            </span>
            <button
              type="button"
              onClick={() =>
                setPage((current) => Math.min(totalPages, current + 1))
              }
              disabled={page >= totalPages}
              className={`${BUTTON} border border-slate-300 bg-white text-navy-900`}
            >
              Sonraki
            </button>
          </nav>
        )}
      </div>
    </section>
  );
}
