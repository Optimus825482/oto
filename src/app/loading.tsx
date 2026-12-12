// Sayfa geçişlerinde tam ekran bloklamayan hafif iskelet.
export default function GlobalLoading() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-dvh w-full flex-col items-center justify-center gap-4 px-6"
    >
      <img
        src="/assets/logo-main.jpg"
        alt="OtoBeyinPazari.com"
        className="h-10 w-auto object-contain"
      />

      <p className="text-sm font-semibold text-slate-500">Yükleniyor…</p>

      <div className="h-1 w-40 overflow-hidden rounded-full bg-slate-200">
        <div className="animate-obp-shimmer h-full w-1/3 rounded-full bg-gradient-to-r from-transparent via-orange-500 to-transparent" />
      </div>
    </div>
  );
}
