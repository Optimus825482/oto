"use client";

import React, { useEffect, useState } from "react";
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Cpu,
  X,
} from "lucide-react";
import { PART_CATEGORIES } from "@/types/domain";
import { Sheet, SheetClose } from "@/components/ui/Sheet";
import type { ShowcaseProduct } from "./ProductShowcase";

export interface ProductQuickViewProps {
  product: ShowcaseProduct | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRequestQuote: (product: ShowcaseProduct) => void;
}

const BUTTON =
  "inline-flex items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-bold transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none motion-reduce:transition-none cursor-pointer";

const GUARANTEES = ["Test garantili", "14 gün iade", "Faturalı"];

function categoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

export function ProductQuickView({
  product,
  open,
  onOpenChange,
  onRequestQuote,
}: ProductQuickViewProps) {
  const images = product?.imageUrls.filter(Boolean) ?? [];
  const [activeIndex, setActiveIndex] = useState(0);
  const [brokenSrc, setBrokenSrc] = useState<string | null>(null);

  // Ürün değişince ilk görselden başla.
  useEffect(() => {
    setActiveIndex(0);
  }, [product?.id]);

  const safeIndex = Math.min(activeIndex, Math.max(0, images.length - 1));
  const currentImage = images[safeIndex];
  const imageMissing = !currentImage || brokenSrc === currentImage;

  const description = product
    ? [product.brand, product.model, product.oemCode ? `OEM ${product.oemCode}` : null]
        .filter(Boolean)
        .join(" • ")
    : undefined;

  return (
    <Sheet
      open={open}
      onOpenChange={onOpenChange}
      title={product?.name ?? "Ürün"}
      description={description || undefined}
      side="responsive"
      bodyClassName="space-y-5"
      closeLabel="Hızlı görünümü kapat"
    >
      {product && (
        <>
          {/* Büyük görsel */}
          <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
            {imageMissing ? (
              <div
                role="img"
                aria-label={`${product.name} görseli yüklenemedi`}
                className="flex aspect-[4/3] w-full items-center justify-center"
              >
                <Cpu className="h-14 w-14 text-slate-300" aria-hidden="true" />
              </div>
            ) : (
              <img
                src={currentImage}
                alt={`${product.name} görseli ${safeIndex + 1}`}
                loading="lazy"
                decoding="async"
                onError={() => setBrokenSrc(currentImage ?? null)}
                className="aspect-[4/3] w-full bg-slate-50 object-contain"
              />
            )}
            {images.length > 0 && (
              <span
                aria-live="polite"
                className="absolute bottom-3 right-3 rounded-md bg-navy-950/80 px-2 py-0.5 text-[11px] font-bold text-white"
              >
                Görsel {safeIndex + 1} / {images.length}
              </span>
            )}
          </div>

          {/* Küçük görseller */}
          {images.length > 1 && (
            <div
              role="group"
              aria-label="Ürün görselleri"
              className="-mt-1 flex gap-2 overflow-x-auto pb-1"
            >
              {images.map((url, index) => (
                <button
                  key={`${url}-${index}`}
                  type="button"
                  onClick={() => setActiveIndex(index)}
                  aria-label={`${product.name} görseli ${index + 1}`}
                  aria-pressed={index === safeIndex}
                  className={`h-16 w-20 shrink-0 overflow-hidden rounded-lg border-2 bg-slate-50 cursor-pointer transition-colors motion-reduce:transition-none ${
                    index === safeIndex
                      ? "border-orange-500"
                      : "border-slate-200 hover:border-slate-300"
                  }`}
                >
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    onError={() => setBrokenSrc(url)}
                    className="h-full w-full bg-slate-50 object-contain"
                  />
                </button>
              ))}
            </div>
          )}

          <div className="space-y-3">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-700">
                {product.brand}
                {product.model ? ` • ${product.model}` : ""}
              </p>
              {product.oemCode && (
                <p className="font-mono text-xs text-slate-500">
                  OEM: {product.oemCode}
                </p>
              )}
            </div>

            <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
              {categoryLabel(product.category)}
            </span>

            {product.description && (
              <p className="text-sm leading-relaxed text-slate-600">
                {product.description}
              </p>
            )}

            <div className="flex items-center gap-2 text-sm font-semibold">
              {product.inStock ? (
                <span className="inline-flex items-center gap-1.5 text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Stokta
                  {product.stockQty > 1 ? ` · ${product.stockQty} adet` : ""}
                </span>
              ) : (
                <span className="text-amber-700">
                  Stokta yok — talep üzerine temin
                </span>
              )}
            </div>

            <ul className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-semibold text-slate-600">
              {GUARANTEES.map((item) => (
                <li key={item} className="flex items-center gap-1.5">
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  {item}
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2 pt-1">
            <SheetClose asChild>
              <button
                type="button"
                onClick={() => onRequestQuote(product)}
                aria-label={`${product.name} için fiyat talep et`}
                className={`${BUTTON} min-h-[48px] w-full bg-orange-600 text-white hover:bg-orange-700`}
              >
                Fiyat Talep Et
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </SheetClose>
            <SheetClose asChild>
              <button
                type="button"
                className={`${BUTTON} min-h-[44px] w-full border border-slate-300 bg-white text-navy-900 hover:bg-slate-50`}
              >
                <X className="h-4 w-4" aria-hidden="true" />
                Kapat
              </button>
            </SheetClose>
          </div>
        </>
      )}
    </Sheet>
  );
}
