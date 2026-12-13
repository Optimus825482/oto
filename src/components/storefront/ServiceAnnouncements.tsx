import Link from "next/link";
import { ArrowRight, Cpu, Repeat } from "lucide-react";
import { formatTRY } from "@/types/domain";
import type { SystemSettingsDTO } from "@/lib/settings";

interface ServiceAnnouncementsProps {
  settings: SystemSettingsDTO;
}

/**
 * Ana sayfa hizmet duyuru bandı. Sunucu tarafında render edilir; aktif
 * hizmetler ve açıklamalar `(storefront)/page.tsx` içinden props ile gelir.
 */
export function ServiceAnnouncements({ settings }: ServiceAnnouncementsProps) {
  const activeServices = [
    settings.enableCoreExchange,
    settings.enableVinProgramming,
  ].filter(Boolean).length;

  if (activeServices === 0) return null;

  return (
    <section
      aria-labelledby="ek-hizmetler-baslik"
      className="border-y border-slate-200 bg-white"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14">
        <div className="mb-6 sm:mb-8">
          <p className="text-xs font-bold tracking-widest text-orange-600">
            EK HİZMETLER
          </p>
          <h2
            id="ek-hizmetler-baslik"
            className="mt-1 text-2xl sm:text-3xl font-extrabold text-navy-950"
          >
            Beyni takmakla bitmiyor
          </h2>
          <p className="mt-1.5 max-w-2xl text-sm text-slate-600 leading-relaxed">
            Eski beyninizi iade edin veya beyninizi şase numaranıza göre
            programlayıp klonlayarak tak-çalıştır teslim alın.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 gap-4 sm:gap-5 ${
            activeServices > 1 ? "sm:grid-cols-2" : ""
          }`}
        >
          {settings.enableCoreExchange && (
            <article className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 sm:p-6 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-11 h-11 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <Repeat className="w-5 h-5 text-orange-400" />
                  </div>
                  <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 tabular-nums">
                    {formatTRY(settings.coreDepositAmount)} depozito
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-navy-950">
                  Eski Beyin İadesi
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  {settings.coreExchangeDescription ||
                    "Arızalı eski beyninizi kargoyla gönderin; depozito siparişte tahsil edilir, yeni beyin tesliminde iade edilir."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
                <p className="text-[11px] font-semibold text-slate-500">
                  Depozito teslimde iade edilir
                </p>
                <Link
                  href="/#talep"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                >
                  <span>Talep Oluştur</span>
                  <ArrowRight className="w-3.5 h-3.5 text-orange-400" />
                </Link>
              </div>
            </article>
          )}

          {settings.enableVinProgramming && (
            <article className="flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-gradient-to-br from-white to-slate-50 p-5 sm:p-6 shadow-xs">
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="w-11 h-11 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
                    <Cpu className="w-5 h-5 text-orange-400" />
                  </div>
                  <span className="inline-flex items-center rounded-full border border-orange-200 bg-orange-50 px-2.5 py-1 text-[11px] font-bold text-orange-800 tabular-nums">
                    +{formatTRY(settings.vinProgrammingFee)}
                  </span>
                </div>
                <h3 className="mt-4 text-lg font-bold text-navy-950">
                  Şaseye Göre Programlama / Klonlama
                </h3>
                <p className="mt-1 text-sm text-slate-600 leading-relaxed">
                  {settings.vinProgrammingDescription ||
                    "Beyniniz şase numaranıza göre programlanıp klonlanır; aracınıza takınca çalışır."}
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80">
                <p className="text-[11px] font-semibold text-slate-500">
                  Tak-çalıştır teslimat
                </p>
                <Link
                  href="/#talep"
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-xl bg-navy-900 hover:bg-navy-800 text-white text-xs font-bold shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
                >
                  <span>Talep Oluştur</span>
                  <ArrowRight className="w-3.5 h-3.5 text-orange-400" />
                </Link>
              </div>
            </article>
          )}
        </div>
      </div>
    </section>
  );
}
