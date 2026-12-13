"use client";

import React, { useEffect, useState } from "react";
import {
  AlertCircle,
  Check,
  Cpu,
  Loader2,
  Save,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";

interface ServiceSettings {
  enableCoreExchange: boolean;
  coreDepositAmount: number;
  enableVinProgramming: boolean;
  vinProgrammingFee: number;
  coreExchangeDescription: string;
  coreExchangeAskInInquiry: boolean;
  vinProgrammingDescription: string;
  vinProgrammingAskInInquiry: boolean;
  enableB2bDealers: boolean;
  b2bDiscountPercent: number;
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-150 ease-out cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-orange-500/40 ${
        checked ? "bg-orange-500" : "bg-slate-300"
      }`}
    >
      <span
        className={`inline-block h-4.5 w-4.5 rounded-full bg-white shadow-sm transition-transform duration-150 ease-out ${
          checked ? "translate-x-5.5" : "translate-x-1"
        }`}
      />
    </button>
  );
}

export function VinProgrammingPanel() {
  const [settings, setSettings] = useState<ServiceSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const res = await fetch("/api/admin/settings", { cache: "no-store" });
        if (!res.ok) throw new Error("Ayarlar yüklenemedi.");
        const data = await res.json();
        if (!cancelled) {
          setSettings(data.settings);
          setLoadError(null);
        }
      } catch {
        if (!cancelled) setLoadError("Ayarlar yüklenemedi. Sayfayı yenileyin.");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  /** Anahtarlar Kaydet'e basmadan anında kaydedilir; hata olursa eski değere döner. */
  async function toggleNow(
    key: "enableVinProgramming" | "vinProgrammingAskInInquiry",
    value: boolean,
    okMessage: string
  ) {
    if (!settings) return;
    const previous = settings[key];
    setSettings((current) => (current ? { ...current, [key]: value } : current));
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: value }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Ayar kaydedilemedi.");
      // Yalnızca ilgili anahtarı sunucudaki değerle eşitle (yazılmamış diğer
      // form alanları ezilmesin).
      setSettings((current) =>
        current ? { ...current, [key]: data.settings[key] } : current
      );
      toast.success(okMessage);
    } catch (err) {
      setSettings((current) => (current ? { ...current, [key]: previous } : current));
      toast.error(err instanceof Error ? err.message : "Bağlantı hatası: ayar kaydedilemedi.");
    }
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          enableVinProgramming: settings.enableVinProgramming,
          vinProgrammingFee: settings.vinProgrammingFee,
          vinProgrammingDescription: settings.vinProgrammingDescription,
          vinProgrammingAskInInquiry: settings.vinProgrammingAskInInquiry,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(data.error || "Ayarlar kaydedilemedi.");
        return;
      }
      setSettings(data.settings);
      toast.success("Şase programlama ayarları kaydedildi.");
    } catch {
      toast.error("Bağlantı hatası: ayarlar kaydedilemedi.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="px-6 py-5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 bg-slate-50/70">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-navy-950 text-white flex items-center justify-center shrink-0">
            <Cpu className="w-5 h-5 text-orange-400" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-navy-950">
              Şaseye Göre Programlama / Klonlama
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Tak-çalıştır teslimat ek hizmeti. Değişiklikler siteye anında yansır.
            </p>
          </div>
        </div>
        {settings && (
          <div className="flex items-center gap-2">
            <span
              className={`text-xs font-semibold ${
                settings.enableVinProgramming ? "text-emerald-700" : "text-slate-500"
              }`}
            >
              {settings.enableVinProgramming ? "Aktif" : "Pasif"}
            </span>
            <ToggleSwitch
              checked={settings.enableVinProgramming}
              onChange={(value) =>
                void toggleNow(
                  "enableVinProgramming",
                  value,
                  value ? "Hizmet aktif edildi, sitede göründü." : "Hizmet pasife alındı, siteden kaldırıldı."
                )
              }
              label="Şase programlama modülünü aktif et"
            />
          </div>
        )}
      </div>

      {loading ? (
        <div className="py-16 flex items-center justify-center gap-2 text-slate-500 text-sm">
          <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
          <span>Modül ayarları yükleniyor...</span>
        </div>
      ) : loadError || !settings ? (
        <div className="p-6">
          <div className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-800">
            <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{loadError || "Ayarlar yüklenemedi."}</span>
          </div>
        </div>
      ) : (
        <form onSubmit={handleSave} className="p-6">
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_20rem] gap-6">
            <div className="space-y-5">
              <div className="rounded-2xl border border-slate-200 p-5 space-y-4">
                <div>
                  <label
                    htmlFor="vin-programming-fee"
                    className="block text-xs font-semibold text-slate-700 mb-1.5"
                  >
                    Programlama Ek Ücreti (₺)
                  </label>
                  <input
                    id="vin-programming-fee"
                    type="number"
                    min={0}
                    step={50}
                    value={settings.vinProgrammingFee}
                    onChange={(e) =>
                      setSettings((current) =>
                        current
                          ? { ...current, vinProgrammingFee: Number(e.target.value) }
                          : current
                      )
                    }
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm font-semibold text-navy-950 focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500"
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5 leading-relaxed">
                    Immobilizer / VIN yazılımı klonlanır; ücret siparişte ek hizmet
                    bedeli olarak taşınır.
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 pt-3 border-t border-slate-200/80">
                  <div>
                    <p className="text-sm font-bold text-navy-950">
                      Talep formunda sor
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 leading-relaxed">
                      Formda &quot;Şase numarasından programlama yapılsın&quot;
                      seçeneği görünür.
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={settings.vinProgrammingAskInInquiry}
                    onChange={(value) =>
                      void toggleNow("vinProgrammingAskInInquiry", value, "Talep formu ayarı kaydedildi.")
                    }
                    label="Talep formunda şase programlama sorulsun"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-slate-200 p-5 space-y-2">
                <label
                  htmlFor="vin-description"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Müşteriye Gösterilecek Duyuru / Açıklama
                </label>
                <textarea
                  id="vin-description"
                  rows={4}
                  maxLength={600}
                  value={settings.vinProgrammingDescription}
                  onChange={(e) =>
                    setSettings((current) =>
                      current
                        ? { ...current, vinProgrammingDescription: e.target.value }
                        : current
                    )
                  }
                  placeholder="Örn: Beyninizi şase numaranıza göre programlayıp klonlayarak gönderiyoruz; aracınıza takınca çalışır."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-navy-950 leading-relaxed focus:outline-none focus:ring-2 focus:ring-orange-500/20 focus:border-orange-500 resize-y"
                />
                <p className="text-[11px] text-slate-500">
                  Ana sayfa duyuru bandında ve talep formunda kısa not olarak
                  gösterilir. Boş bırakılırsa standart metin kullanılır.
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-orange-500" />
                  Ücret siparişte ek hizmet bedeli olarak talepte taşınır.
                </p>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-navy-900 hover:bg-navy-800 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Save className="w-4 h-4" />
                  )}
                  <span>{saving ? "Kaydediliyor..." : "Ayarları Kaydet"}</span>
                </button>
              </div>
            </div>

            <aside className="rounded-2xl bg-navy-950 text-white p-5 border border-white/10">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <Check className="w-4 h-4 text-orange-400" />
                Bu modül aktive edildiğinde neler olur?
              </h3>
              <ul className="mt-4 space-y-3 text-xs leading-relaxed text-slate-300">
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                  <span>
                    {settings.vinProgrammingAskInInquiry
                      ? "Talep formunda müşteriye şase programlama seçeneği sorulur."
                      : "Talep formunda seçenek gizlenir; hizmet yalnızca duyurulur."}
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                  <span>Ana sayfada hizmet duyuru bandı yayınlanır.</span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                  <span>
                    Admin talepler listesinde &quot;VIN programlama&quot; işareti
                    görünür.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <Check className="w-3.5 h-3.5 mt-0.5 shrink-0 text-orange-400" />
                  <span>
                    Ücret, sipariş akışında ek hizmet bedeli olarak taşınır.
                  </span>
                </li>
              </ul>
              <div className="mt-5 rounded-xl bg-white/5 border border-white/10 p-3">
                <p className="text-[11px] text-slate-300">Güncel ek ücret</p>
                <p className="text-lg font-extrabold text-orange-400 tabular-nums">
                  {settings.vinProgrammingFee.toLocaleString("tr-TR")} ₺
                </p>
              </div>
            </aside>
          </div>
        </form>
      )}
    </section>
  );
}
