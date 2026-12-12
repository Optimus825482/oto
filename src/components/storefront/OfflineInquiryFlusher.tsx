"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, X } from "lucide-react";
import { flushInquiryQueue } from "@/lib/offline-inquiry-queue";

/**
 * Çevrimdışı kuyruğu mount'ta ve bağlantı geri geldiğinde Boşaltır.
 * Gönderim olursa kısa süreli bir alt bildirim gösterir.
 */
export function OfflineInquiryFlusher() {
  const [sentCodes, setSentCodes] = useState<string[]>([]);
  const hideTimer = useRef<number | null>(null);

  useEffect(() => {
    let active = true;

    const run = async () => {
      if (!navigator.onLine) return;
      const { sent } = await flushInquiryQueue();
      if (!active || sent.length === 0) return;

      setSentCodes(sent);
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
      hideTimer.current = window.setTimeout(() => setSentCodes([]), 8000);
    };

    void run();
    const onOnline = () => {
      void run();
    };
    window.addEventListener("online", onOnline);

    return () => {
      active = false;
      window.removeEventListener("online", onOnline);
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    };
  }, []);

  if (sentCodes.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="obp-offline-badge no-print fixed inset-x-4 bottom-[calc(1rem_+_env(safe-area-inset-bottom))] z-[70] mx-auto flex max-w-md items-start gap-3 rounded-2xl bg-navy-950 px-4 py-3 text-white shadow-xl ring-1 ring-orange-500/40"
    >
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-bold">
          Bekleyen {sentCodes.length} talebiniz gönderildi
        </p>
        <p className="mt-0.5 truncate font-mono text-xs text-orange-200">
          {sentCodes.slice(0, 3).join(" • ")}
          {sentCodes.length > 3 ? ` +${sentCodes.length - 3}` : ""}
        </p>
      </div>
      <button
        type="button"
        onClick={() => setSentCodes([])}
        aria-label="Bildirimi kapat"
        className="-my-1 -mr-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
      >
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
