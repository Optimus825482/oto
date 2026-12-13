import Image from "next/image";

/** Bakım modunda vitrin yerine gösterilen "Kısa bir süre sonra yayındayız" sayfası. */
export function ComingSoon({
  title,
  message,
}: {
  title: string;
  message: string;
}) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-gradient-to-b from-navy-900 to-slate-900 px-6 text-center text-white">
      <meta name="robots" content="noindex, nofollow" />
      <Image
        src="/assets/logo-main.jpg"
        alt="OtoBeyinPazari.com"
        width={160}
        height={160}
        priority
        className="mb-8 h-28 w-28 rounded-3xl object-cover shadow-2xl"
      />
      <h1 className="max-w-xl text-3xl font-extrabold sm:text-4xl">{title}</h1>
      <p className="mt-4 max-w-lg text-base text-slate-300">{message}</p>
      <div
        className="mt-8 h-1.5 w-40 overflow-hidden rounded-full bg-white/10"
        aria-hidden
      >
        <div className="h-full w-1/2 animate-pulse rounded-full bg-orange-500" />
      </div>
    </main>
  );
}
