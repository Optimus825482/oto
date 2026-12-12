"use client";
import { useEffect, useRef } from "react";

/** Calls refresh() on server push (SSE); falls back to slow polling if the stream is down. */
export function useLiveRefresh(refresh: () => void) {
  const ref = useRef(refresh);
  ref.current = refresh;

  useEffect(() => {
    let timer: number | undefined;
    let debounce: number | undefined;
    let connected = false;
    const es = new EventSource("/api/events");
    const run = () => {
      // Gizli sekmede yenileme yapma; sekmeye dönünce onVis zaten tazeler.
      if (document.visibilityState === "hidden") return;
      window.clearTimeout(debounce);
      // Olay fırtınasını birleştir (teklif/talep/sipariş aynı anda düşebilir).
      debounce = window.setTimeout(() => ref.current(), 400);
    };
    es.addEventListener("change", run);
    es.onopen = () => {
      if (!connected) connected = true;
      else run(); // reconnected: catch up
    };
    timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && es.readyState !== 1) ref.current();
    }, 30_000);
    const onVis = () => document.visibilityState === "visible" && run();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      es.close();
      window.clearInterval(timer);
      window.clearTimeout(debounce);
      document.removeEventListener("visibilitychange", onVis);
    };
  }, []);
}
