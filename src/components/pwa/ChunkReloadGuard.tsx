"use client";

import { useEffect } from "react";

/**
 * Deploy sonrası eski chunk hash'leri silinir; açık sekmedeki eski build
 * "Loading chunk X failed" (ChunkLoadError) alır. Bu koruma hatayı yakalar ve
 * sayfayı bir kez yenileyerek yeni build'e geçer.
 *
 * Sonsuz yenileme döngüsünü önlemek için oturum başına en fazla
 * MAX_RELOADS kez ve RELOAD_COOLDOWN_MS aralıkla yenilenir.
 */
const RELOAD_KEY = "obp:chunk-reload";
const MAX_RELOADS = 2;
const RELOAD_COOLDOWN_MS = 30_000;
const WINDOW_MS = 10 * 60 * 1000;

function isChunkError(value: unknown): boolean {
  if (!value) return false;
  const message =
    value instanceof Error
      ? value.message
      : String((value as { message?: unknown }).message ?? "");
  const name =
    value instanceof Error
      ? value.name
      : String((value as { name?: unknown }).name ?? "");
  return (
    name === "ChunkLoadError" ||
    /Loading (CSS )?chunk|ChunkLoadError/i.test(message)
  );
}

function reloadOnce() {
  try {
    const raw = window.sessionStorage.getItem(RELOAD_KEY);
    const state = raw ? (JSON.parse(raw) as { at: number; count: number }) : null;
    const now = Date.now();
    const recent = state && now - state.at < WINDOW_MS;

    if (recent && state.count >= MAX_RELOADS) return;
    if (state && now - state.at < RELOAD_COOLDOWN_MS) return;

    window.sessionStorage.setItem(
      RELOAD_KEY,
      JSON.stringify({ at: now, count: recent ? state.count + 1 : 1 })
    );
  } catch {
    // sessionStorage kullanılamıyorsa (gizli mod vb.) yenilemeyi yine denemeyiz.
    return;
  }
  window.location.reload();
}

export function ChunkReloadGuard() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      if (isChunkError(event.error) || isChunkError(event.message)) {
        reloadOnce();
      }
    };

    const onRejection = (event: PromiseRejectionEvent) => {
      if (isChunkError(event.reason)) {
        reloadOnce();
      }
    };

    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);

    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);

  return null;
}
