"use client";

import React, { useCallback, useEffect, useState } from "react";
import { X, ChevronLeft, ChevronRight, ImageOff } from "lucide-react";

interface PhotoGalleryProps {
  photos: string[];
  alt: string;
  emptyText?: string;
  caption?: string;
}

/**
 * Gerçek parça fotoğraf galerisi.
 * Boşsa bilgi kutusu, doluysa büyük görsel + thumbnail şeridi + lightbox.
 */
export function PhotoGallery({
  photos,
  alt,
  emptyText = "Henüz görsel eklenmedi.",
  caption,
}: PhotoGalleryProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const [failed, setFailed] = useState<Record<number, boolean>>({});

  const safeIndex = Math.min(activeIndex, Math.max(0, photos.length - 1));
  const close = useCallback(() => setOpen(false), []);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") close();
      if (event.key === "ArrowRight") {
        setActiveIndex((index) => (index + 1) % photos.length);
      }
      if (event.key === "ArrowLeft") {
        setActiveIndex(
          (index) => (index - 1 + photos.length) % photos.length
        );
      }
    };
    window.addEventListener("keydown", onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [open, photos.length, close]);

  if (photos.length === 0) {
    return (
      <div className="flex items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white border border-slate-200">
          <ImageOff className="h-5 w-5 text-slate-500" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-600">{emptyText}</p>
      </div>
    );
  }

  return (
    <div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[minmax(0,1fr)_96px]">
        <button
          type="button"
          onClick={() => {
            setActiveIndex(safeIndex);
            setOpen(true);
          }}
          className="group relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100 text-left cursor-zoom-in"
          aria-label={`${alt} — büyük boyut olarak aç`}
        >
          {failed[safeIndex] ? (
            <span className="flex h-full w-full items-center justify-center text-sm text-slate-500">
              Görsel yüklenemedi
            </span>
          ) : (
            <img
              src={photos[safeIndex]}
              alt={alt}
              loading="lazy"
              decoding="async"
              onError={() =>
                setFailed((current) => ({ ...current, [safeIndex]: true }))
              }
              className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02] motion-reduce:transition-none"
            />
          )}
          {photos.length > 1 && (
            <span className="absolute bottom-2 right-2 rounded-md bg-navy-950/80 px-2 py-0.5 text-[11px] font-bold text-white">
              {safeIndex + 1}/{photos.length}
            </span>
          )}
        </button>

        {photos.length > 1 && (
          <div className="flex gap-2 overflow-x-auto sm:flex-col sm:overflow-visible">
            {photos.map((photo, index) => (
              <button
                key={`${photo}-${index}`}
                type="button"
                onClick={() => setActiveIndex(index)}
                aria-label={`Görsel ${index + 1}`}
                aria-pressed={index === safeIndex}
                className={`h-20 w-20 shrink-0 overflow-hidden rounded-xl border-2 transition-[border-color,opacity] duration-150 motion-reduce:transition-none ${
                  index === safeIndex
                    ? "border-orange-600"
                    : "border-transparent opacity-80 hover:opacity-100"
                }`}
              >
                <img
                  src={photo}
                  alt=""
                  loading="lazy"
                  decoding="async"
                  className="h-full w-full object-cover"
                />
              </button>
            ))}
          </div>
        )}
      </div>

      {caption && <p className="mt-2 text-xs text-slate-500">{caption}</p>}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={alt}
          className="fixed inset-0 z-[80] flex items-center justify-center bg-navy-950/90 p-4"
          onClick={close}
        >
          <button
            type="button"
            onClick={close}
            aria-label="Görseli kapat"
            className="absolute right-4 top-4 rounded-lg bg-white/10 p-2 text-white hover:bg-white/20 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>

          {photos.length > 1 && (
            <>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveIndex(
                    (index) => (index - 1 + photos.length) % photos.length
                  );
                }}
                aria-label="Önceki görsel"
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors"
              >
                <ChevronLeft className="h-6 w-6" />
              </button>
              <button
                type="button"
                onClick={(event) => {
                  event.stopPropagation();
                  setActiveIndex((index) => (index + 1) % photos.length);
                }}
                aria-label="Sonraki görsel"
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full bg-white/10 p-3 text-white hover:bg-white/20 transition-colors"
              >
                <ChevronRight className="h-6 w-6" />
              </button>
            </>
          )}

          <img
            src={photos[safeIndex]}
            alt={alt}
            onClick={(event) => event.stopPropagation()}
            className="max-h-[85vh] max-w-full rounded-xl object-contain"
          />
        </div>
      )}
    </div>
  );
}
