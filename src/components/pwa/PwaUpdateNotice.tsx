"use client";

import { useEffect, useRef, useState } from "react";
import { RotateCw, X } from "lucide-react";

const AUTO_HIDE_MS = 12000;

export function PwaUpdateNotice() {
  const [visible, setVisible] = useState(false);
  const shownRef = useRef(false);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return;

    // İlk kurulumda controller henüz yoktur; bildirim yalnız gerçek güncellemede gösterilir.
    if (!navigator.serviceWorker.controller) return;

    const clearHideTimer = () => {
      if (hideTimer.current !== null) {
        window.clearTimeout(hideTimer.current);
        hideTimer.current = null;
      }
    };

    const handleControllerChange = () => {
      if (shownRef.current) return;
      shownRef.current = true;

      setVisible(true);
      clearHideTimer();
      hideTimer.current = window.setTimeout(() => {
        setVisible(false);
        hideTimer.current = null;
      }, AUTO_HIDE_MS);
    };

    navigator.serviceWorker.addEventListener(
      "controllerchange",
      handleControllerChange
    );

    return () => {
      navigator.serviceWorker.removeEventListener(
        "controllerchange",
        handleControllerChange
      );
      clearHideTimer();
    };
  }, []);

  if (!visible) return null;

  function dismiss() {
    setVisible(false);
    if (hideTimer.current !== null) {
      window.clearTimeout(hideTimer.current);
      hideTimer.current = null;
    }
  }

  return (
    <div
      role="status"
      className="obp-offline-badge no-print fixed bottom-[calc(1rem_+_env(safe-area-inset-bottom))] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-full bg-navy-950 px-4 py-2 text-xs font-semibold text-white shadow-lg ring-1 ring-orange-500/40"
    >
      <span>Yeni sürüm hazır</span>
      <button
        type="button"
        onClick={() => window.location.reload()}
        className="inline-flex min-h-9 items-center gap-1 rounded-full bg-orange-500 px-3 py-1.5 text-[11px] font-bold text-white transition-colors hover:bg-orange-600"
      >
        <RotateCw className="h-3 w-3" />
        Yenile
      </button>
      <button
        type="button"
        aria-label="Güncelleme bildirimini kapat"
        onClick={dismiss}
        className="-my-1 -mr-1 inline-flex h-9 w-9 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
