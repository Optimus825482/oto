"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import React, { useCallback, useEffect, useId, useRef, useState } from "react";

export type SheetSide = "bottom" | "right" | "responsive";

/**
 * Sheet içeriğinden animasyonlu kapatma tetiklemek için.
 * Radix Dialog.Close'u Sheet'in kendi kökü içinde kullanır; dışarıdan
 * doğrudan Dialog.Close kullanmak context hatası verir.
 */
export function SheetClose({
  children,
  asChild = true,
}: {
  children: React.ReactNode;
  asChild?: boolean;
}) {
  return <Dialog.Close asChild={asChild}>{children}</Dialog.Close>;
}

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Dialog başlığı — Radix erişilebilirliği için zorunlu. */
  title: string;
  description?: string;
  hideTitle?: boolean;
  /**
   * bottom: mobil alt panel · right: yan çekmece · responsive: mobilde alt panel,
   * 640px üzerinde ortalanmış diyalog (varsayılan).
   */
  side?: SheetSide;
  children: React.ReactNode;
  /** İçerik kutusuna ek sınıflar (ör. genişlik). */
  className?: string;
  /** Kaydırılabilir gövdeye ek sınıflar. */
  bodyClassName?: string;
  closeLabel?: string;
  /** true ise drag ile kapatma devre dışı (ör. zorunlu form). */
  disableDrag?: boolean;
  /** true ise Escape/overlay/kapat butonu kapanışı yok sayar (ör. gönderim sürerken). */
  preventClose?: boolean;
  /** Başlık şeridinin tonu. Koyu zeminli sheet'lerde "dark" kullan. */
  tone?: "light" | "dark";
}

const EXIT_MS: Record<SheetSide, number> = {
  bottom: 320,
  right: 260,
  responsive: 260,
};

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

export function Sheet({
  open,
  onOpenChange,
  title,
  description,
  hideTitle = false,
  side = "responsive",
  children,
  className = "",
  bodyClassName = "",
  closeLabel = "Paneli kapat",
  disableDrag = false,
  preventClose = false,
  tone = "light",
}: SheetProps) {
  const titleId = useId();
  const descriptionId = useId();
  const backKeyRef = useRef(`obp-sheet-${titleId.replace(/[^a-zA-Z0-9_-]/g, "")}`);

  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [entered, setEntered] = useState(false);
  const [closing, setClosing] = useState(false);
  const [swiping, setSwiping] = useState(false);
  // Mobil alt panel mi? (responsive + <640px veya bottom)
  const [isBottom, setIsBottom] = useState(side === "bottom");

  // --- Giriş animasyonu -----------------------------------------------------
  useEffect(() => {
    if (!open) {
      setEntered(false);
      setClosing(false);
      return;
    }
    const reduced = prefersReducedMotion();
    if (reduced) {
      setEntered(true);
      if (overlayRef.current) overlayRef.current.style.opacity = "";
      return;
    }
    if (overlayRef.current) overlayRef.current.style.opacity = "0";
    let frame2 = 0;
    const frame1 = window.requestAnimationFrame(() => {
      frame2 = window.requestAnimationFrame(() => {
        if (closingRef.current) return;
        setEntered(true);
        if (overlayRef.current) overlayRef.current.style.opacity = "";
      });
    });
    return () => {
      window.cancelAnimationFrame(frame1);
      window.cancelAnimationFrame(frame2);
    };
  }, [open]);

  // --- Hangi sunum aktif? ---------------------------------------------------
  useEffect(() => {
    if (side !== "responsive") {
      setIsBottom(side === "bottom");
      return;
    }
    const mq = window.matchMedia("(min-width: 640px)");
    const update = () => setIsBottom(!mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, [side]);

  // --- Kapanış: önce çıkış animasyonu, sonra Radix'i kapat ------------------
  const closeTimer = useRef<number | undefined>(undefined);
  const closingRef = useRef(false);

  const requestClose = useCallback(() => {
    if (preventClose || closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setEntered(false);
    if (overlayRef.current) overlayRef.current.style.opacity = "0";
    const duration = prefersReducedMotion() ? 10 : EXIT_MS[side];
    closeTimer.current = window.setTimeout(() => {
      closingRef.current = false;
      onOpenChange(false);
    }, duration);
  }, [onOpenChange, preventClose, side]);

  useEffect(() => {
    return () => {
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
    };
  }, []);

  // Dışarıdan open=true verilerek (onOpenChange bypass) yeniden açılırsa
  // bekleyen kapanış zamanlayıcısını iptal et.
  useEffect(() => {
    if (!open || !closeTimer.current) return;
    window.clearTimeout(closeTimer.current);
    closeTimer.current = undefined;
    closingRef.current = false;
    setClosing(false);
  }, [open]);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      if (next) {
        // Kapanış animasyonu sürerken yeniden açılırsa eski zamanlayıcı
        // yeni paneli kapatmasın.
        if (closeTimer.current) {
          window.clearTimeout(closeTimer.current);
          closeTimer.current = undefined;
        }
        closingRef.current = false;
        setClosing(false);
        onOpenChange(true);
        return;
      }
      requestClose();
    },
    [onOpenChange, requestClose]
  );

  // requestClose kimliği her render'da değişebilir; history effect'i bundan etkilenmesin.
  const requestCloseRef = useRef(requestClose);
  useEffect(() => {
    requestCloseRef.current = requestClose;
  }, [requestClose]);

  // --- Android geri tuşu: panel açıkken Back paneli kapatır -----------------
  useEffect(() => {
    if (!open) return;
    const key = backKeyRef.current;
    try {
      if (!(history.state && history.state[key])) {
        history.pushState({ ...(history.state || {}), [key]: true }, "");
      }
    } catch {
      // history erişilemezse sessiz geç
    }
    const onPop = () => {
      // İç içe sheet'lerde üstteki kapanınca popstate aşağıdakine de ulaşır.
      // Kendi history kaydımız hâlâ geçerliyse kapanma.
      if (history.state && history.state[key]) return;
      requestCloseRef.current();
    };
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener("popstate", onPop);
      // UI üzerinden kapatıldıysa açılışta eklenen history kaydını tüket;
      // aksi halde kullanıcı bir sonraki Back'te boş bir adım yaşar.
      try {
        if (history.state && history.state[key]) {
          history.back();
        }
      } catch {
        // yoksay
      }
    };
  }, [open]);

  // --- Visual Viewport: klavye panelin üstüne binmesin ----------------------
  useEffect(() => {
    if (!open || !isBottom) return;
    const content = contentRef.current;
    const vv = window.visualViewport;
    if (!content || !vv) return;

    function update() {
      if (!content || !vv) return;
      const keyboard = Math.max(0, window.innerHeight - vv.height);
      const focused = document.activeElement;
      const isField =
        !!focused &&
        content.contains(focused) &&
        /^(INPUT|TEXTAREA|SELECT)$/.test(focused.tagName);

      if (isField && keyboard > 120) {
        content.dataset.keyboard = "open";
        content.style.height = `${Math.max(240, vv.height - 8)}px`;
        content.style.bottom = `${keyboard}px`;
      } else {
        delete content.dataset.keyboard;
        content.style.height = "";
        content.style.bottom = "";
      }
    }

    update();
    vv.addEventListener("resize", update);
    vv.addEventListener("scroll", update);
    document.addEventListener("focusin", update);
    document.addEventListener("focusout", update);
    return () => {
      vv.removeEventListener("resize", update);
      vv.removeEventListener("scroll", update);
      document.removeEventListener("focusin", update);
      document.removeEventListener("focusout", update);
      if (content) {
        delete content.dataset.keyboard;
        content.style.height = "";
        content.style.bottom = "";
      }
    };
  }, [open, isBottom]);

  // --- Drag-to-dismiss (yalnız alt panelde, tutamaç/başlık yüzeyinden) ------
  const drag = useRef({
    active: false,
    pointerId: -1,
    startY: 0,
    startX: 0,
    startedAt: 0,
    offset: 0,
  });

  const onDragStart = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      if (!isBottom || disableDrag || !event.isPrimary) return;
      if (event.pointerType === "mouse" && event.button !== 0) return;
      // Buton/link/input üzerinden başlayan dokunuş drag başlatmaz.
      const target = event.target as HTMLElement;
      if (target.closest("button, a, input, select, textarea, [data-no-drag]")) {
        return;
      }
      if (drag.current.active) return; // çoklu dokunma koruması

      const content = contentRef.current;
      if (!content) return;

      drag.current = {
        active: true,
        pointerId: event.pointerId,
        startY: event.clientY,
        startX: event.clientX,
        startedAt: performance.now(),
        offset: 0,
      };
      event.currentTarget.setPointerCapture(event.pointerId);
      content.style.transition = "none";
      content.style.willChange = "transform";
      setSwiping(true);
    },
    [disableDrag, isBottom]
  );

  const onDragMove = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = drag.current;
      if (!state.active || event.pointerId !== state.pointerId) return;
      const content = contentRef.current;
      if (!content) return;

      const dyRaw = event.clientY - state.startY;
      const dx = event.clientX - state.startX;
      // Yatay hareket daha baskınsa jesti bırak.
      if (Math.abs(dx) > Math.abs(dyRaw) && Math.abs(dx) > 12) return;

      // Üst kenarda lastik bant, aşağıda birebir takip.
      const dy = dyRaw >= 0 ? dyRaw : dyRaw * 0.15;
      state.offset = dy;
      content.style.transform = `translateY(${dy}px)`;

      if (overlayRef.current) {
        const height = content.getBoundingClientRect().height || 1;
        overlayRef.current.style.opacity = String(
          1 - Math.min(Math.max(dy, 0) / height, 1)
        );
      }
    },
    []
  );

  const finishDrag = useCallback(
    (event: React.PointerEvent<HTMLDivElement>) => {
      const state = drag.current;
      if (!state.active || event.pointerId !== state.pointerId) return;
      state.active = false;

      const content = contentRef.current;
      if (!content) return;

      // Geçişi geri açmadan önce data-swiping'ı kaldır; aksi halde
      // snap-back animasyonsuz zıplar.
      content.removeAttribute("data-swiping");
      setSwiping(false);

      const height = content.getBoundingClientRect().height || 1;
      const elapsed = Math.max(performance.now() - state.startedAt, 1);
      const velocity = state.offset / elapsed; // px/ms
      const projected = state.offset + velocity * 200;

      content.style.transition = "";
      content.style.willChange = "";
      content.style.transform = "";
      if (overlayRef.current) overlayRef.current.style.opacity = "";

      const shouldClose =
        state.offset > 8 && (projected > height * 0.4 || velocity > 0.5);

      if (shouldClose) {
        requestClose();
      }
      drag.current.offset = 0;
    },
    [requestClose]
  );

  return (
    <Dialog.Root open={open} onOpenChange={handleOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay
          ref={overlayRef}
          data-closing={closing || undefined}
          className="obp-sheet-overlay"
        />
        <Dialog.Content
          ref={contentRef}
          aria-describedby={description ? descriptionId : undefined}
          data-side={side}
          data-tone={tone}
          data-entered={entered ? "true" : "false"}
          data-swiping={swiping ? "true" : undefined}
          className={`obp-sheet ${className}`}
        >
          {isBottom && !disableDrag && (
            <div
              className="obp-sheet-handle"
              onPointerDown={onDragStart}
              onPointerMove={onDragMove}
              onPointerUp={finishDrag}
              onPointerCancel={finishDrag}
              aria-hidden="true"
            >
              <span />
            </div>
          )}

          <div className="obp-sheet-head">
            <div className="min-w-0">
              <Dialog.Title
                id={titleId}
                className={
                  hideTitle
                    ? "sr-only"
                    : "truncate text-base font-extrabold text-navy-900"
                }
              >
                {title}
              </Dialog.Title>
              {description && (
                <Dialog.Description
                  id={descriptionId}
                  className="mt-0.5 line-clamp-2 text-xs text-slate-500"
                >
                  {description}
                </Dialog.Description>
              )}
            </div>
            <Dialog.Close
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-500"
              aria-label={closeLabel}
            >
              <X className="h-5 w-5" />
            </Dialog.Close>
          </div>

          <div className={`obp-sheet-body obp-sheet-safe ${bodyClassName}`}>
            {children}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
