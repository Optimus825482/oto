"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  UserX,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { CsvDownloadButton } from "@/components/admin/CsvDownloadButton";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { formatTRY } from "@/types/domain";

interface SupplierRow {
  id: string;
  companyName: string;
  city: string;
  district: string | null;
  taxNumber: string | null;
  iban: string | null;
  balance: number;
  isApproved: boolean;
  user: {
    email: string;
    fullName: string;
    phone: string | null;
  };
}

type Feedback = { type: "success" | "error"; text: string };

type ModalState =
  | { mode: "create" }
  | { mode: "edit"; supplier: SupplierRow }
  | null;

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";

const EMPTY_FORM = {
  companyName: "",
  contactName: "",
  email: "",
  password: "",
  phone: "",
  city: "",
  district: "",
  taxNumber: "",
  iban: "",
  isApproved: false,
};

export default function SupplierManagementPage() {
  const [suppliers, setSuppliers] = useState<SupplierRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [modal, setModal] = useState<ModalState>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async (silent = false) => {
    if (silent) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }
    try {
      const res = await fetch("/api/admin/suppliers", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Tedarikçiler yüklenemedi.");
        return;
      }
      setSuppliers(json.suppliers ?? []);
      setError(null);
    } catch {
      setError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function handleDeactivate(supplier: SupplierRow) {
    const confirmed = window.confirm(
      `${supplier.companyName} tedarikçisini pasife almak istediğinize emin misiniz? Sipariş ve teklif geçmişi korunur.`
    );
    if (!confirmed) return;

    setBusyId(supplier.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/suppliers/${supplier.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "Tedarikçi pasife alınamadı.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `${supplier.companyName} pasife alındı.`,
      });
      await load(true);
    } catch {
      setFeedback({
        type: "error",
        text: "Sunucu ile bağlantı kurulamadı.",
      });
    } finally {
      setBusyId(null);
    }
  }

  function handleSaved(message: string) {
    setModal(null);
    setFeedback({ type: "success", text: message });
    void load(true);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/muhasebe" label="Muhasebe Özeti" />
        <AdminBreadcrumb
          items={[
            { label: "Ön Muhasebe", href: "/admin/muhasebe" },
            { label: "Tedarikçi Yönetimi" },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Building2 className="w-6 h-6 text-orange-500" />
            <span>Tedarikçi Yönetimi</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Tedarikçi tanımlarını ve sistem giriş hesaplarını yönetin.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <CsvDownloadButton type="supplier-payouts" label="Hakedişleri CSV indir" />
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label="Tedarikçileri yenile"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50"
          >
            <RefreshCw
              className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`}
            />
          </button>
          <button
            type="button"
            onClick={() => setModal({ mode: "create" })}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Yeni Tedarikçi</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium border flex items-start gap-2 ${
            feedback.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200"
              : "bg-rose-50 text-rose-900 border-rose-200"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {loading && suppliers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
          Tedarikçiler yükleniyor...
        </div>
      ) : error && suppliers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-3">
          <p className="text-sm font-medium text-rose-800">{error}</p>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold active:scale-[0.97] cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            Tekrar dene
          </button>
        </div>
      ) : (
        <>
          {error && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-medium text-rose-800">
              {error}
            </div>
          )}

          {suppliers.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
              Henüz tedarikçi tanımlanmadı. &ldquo;Yeni Tedarikçi&rdquo; ile
              başlayın.
            </div>
          ) : (
            <>
              {/* Masaüstü tablo */}
              <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                        <th className="py-3.5 px-4">Firma</th>
                        <th className="py-3.5 px-4">Yetkili</th>
                        <th className="py-3.5 px-4">E-posta</th>
                        <th className="py-3.5 px-4">Telefon</th>
                        <th className="py-3.5 px-4">Şehir</th>
                        <th className="py-3.5 px-4 text-right">Bakiye</th>
                        <th className="py-3.5 px-4">Durum</th>
                        <th className="py-3.5 px-4 text-right">İşlemler</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {suppliers.map((supplier) => {
                        const busy = busyId === supplier.id;
                        return (
                          <tr
                            key={supplier.id}
                            className={`hover:bg-slate-50/70 transition-colors ${
                              supplier.isApproved ? "" : "opacity-60"
                            }`}
                          >
                            <td className="py-3.5 px-4 font-bold text-navy-900">
                              {supplier.companyName}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {supplier.user.fullName}
                            </td>
                            <td className="py-3.5 px-4 text-slate-600">
                              {supplier.user.email}
                            </td>
                            <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                              {supplier.user.phone || "—"}
                            </td>
                            <td className="py-3.5 px-4 text-slate-700">
                              {supplier.city}
                            </td>
                            <td className="py-3.5 px-4 text-right font-extrabold tabular-nums text-navy-900">
                              {formatTRY(supplier.balance)}
                            </td>
                            <td className="py-3.5 px-4">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                                  supplier.isApproved
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-slate-200 text-slate-600"
                                }`}
                              >
                                {supplier.isApproved ? "Onaylı" : "Pasif"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <div className="flex items-center justify-end gap-2">
                                <button
                                  type="button"
                                  onClick={() =>
                                    setModal({ mode: "edit", supplier })
                                  }
                                  aria-label={`${supplier.companyName} tedarikçisini düzenle`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-xs font-bold transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Düzenle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeactivate(supplier)}
                                  disabled={busy || !supplier.isApproved}
                                  aria-label={`${supplier.companyName} tedarikçisini pasife al`}
                                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                  {busy ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                  ) : (
                                    <UserX className="w-3.5 h-3.5" />
                                  )}
                                  Pasife Al
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Mobil kart görünümü */}
              <div className="xl:hidden space-y-3">
                {suppliers.map((supplier) => {
                  const busy = busyId === supplier.id;
                  return (
                    <div
                      key={supplier.id}
                      className={`bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3 ${
                        supplier.isApproved ? "" : "opacity-60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-sm font-bold text-navy-900">
                            {supplier.companyName}
                          </p>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {supplier.user.fullName} • {supplier.city}
                          </p>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-bold whitespace-nowrap ${
                            supplier.isApproved
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-slate-200 text-slate-600"
                          }`}
                        >
                          {supplier.isApproved ? "Onaylı" : "Pasif"}
                        </span>
                      </div>

                      <div className="space-y-1 text-xs text-slate-600">
                        <p className="break-all">
                          <span className="font-semibold text-slate-500">
                            E-posta:
                          </span>{" "}
                          {supplier.user.email}
                        </p>
                        <p>
                          <span className="font-semibold text-slate-500">
                            Telefon:
                          </span>{" "}
                          {supplier.user.phone || "—"}
                        </p>
                      </div>

                      <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
                        <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                          Bakiye
                        </span>
                        <span className="text-sm font-extrabold tabular-nums text-navy-900">
                          {formatTRY(supplier.balance)}
                        </span>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setModal({ mode: "edit", supplier })}
                          aria-label={`${supplier.companyName} tedarikçisini düzenle`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-xs font-bold transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Düzenle
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeactivate(supplier)}
                          disabled={busy || !supplier.isApproved}
                          aria-label={`${supplier.companyName} tedarikçisini pasife al`}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-rose-200 hover:bg-rose-50 text-rose-700 text-xs font-bold transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          {busy ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <UserX className="w-3.5 h-3.5" />
                          )}
                          Pasife Al
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </>
      )}

      {modal && (
        <SupplierModal
          mode={modal.mode}
          supplier={modal.mode === "edit" ? modal.supplier : null}
          onClose={() => setModal(null)}
          onSaved={handleSaved}
        />
      )}
    </div>
  );
}

function SupplierModal({
  mode,
  supplier,
  onClose,
  onSaved,
}: {
  mode: "create" | "edit";
  supplier: SupplierRow | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [form, setForm] = useState(() =>
    supplier
      ? {
          companyName: supplier.companyName,
          contactName: supplier.user.fullName,
          email: supplier.user.email,
          password: "",
          phone: supplier.user.phone ?? "",
          city: supplier.city,
          district: supplier.district ?? "",
          taxNumber: supplier.taxNumber ?? "",
          iban: supplier.iban ?? "",
          isApproved: supplier.isApproved,
        }
      : EMPTY_FORM
  );
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  function update<K extends keyof typeof form>(
    key: K,
    value: (typeof form)[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setFormError(null);

    const payload = {
      companyName: form.companyName.trim(),
      contactName: form.contactName.trim(),
      email: form.email.trim(),
      phone: form.phone.trim(),
      city: form.city.trim(),
      district: form.district.trim() || undefined,
      taxNumber: form.taxNumber.trim() || undefined,
      iban: form.iban.trim() || undefined,
      isApproved: form.isApproved,
      ...(mode === "create" || form.password
        ? { password: form.password }
        : {}),
    };

    setSubmitting(true);
    try {
      const res = await fetch(
        mode === "create"
          ? "/api/admin/suppliers"
          : `/api/admin/suppliers/${supplier?.id}`,
        {
          method: mode === "create" ? "POST" : "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Tedarikçi kaydedilemedi.");
        return;
      }
      onSaved(
        mode === "create"
          ? `${payload.companyName} tedarikçisi ve giriş hesabı oluşturuldu.`
          : `${payload.companyName} tedarikçisi güncellendi.`
      );
    } catch {
      setFormError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !submitting) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-navy-950/60 backdrop-blur-xs z-50" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed left-1/2 top-1/2 z-50 w-[calc(100%-1.5rem)] max-w-2xl max-h-[90dvh] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-2xl bg-white shadow-2xl"
        >
          <div className="flex items-center justify-between gap-3 bg-navy-900 px-5 py-4 text-white">
            <div>
              <Dialog.Title className="text-base font-extrabold">
                {mode === "create" ? "Yeni Tedarikçi" : "Tedarikçiyi Düzenle"}
              </Dialog.Title>
              <p className="text-[11px] text-white/70 mt-0.5">
                {mode === "create"
                  ? "Firma bilgileri ve sistem giriş hesabı birlikte oluşturulur."
                  : "Boş bırakılan alanlar değiştirilmez; şifre opsiyoneldir."}
              </p>
            </div>
            <Dialog.Close
              disabled={submitting}
              aria-label="Kapat"
              className="rounded-lg p-1.5 hover:bg-white/10 active:scale-[0.97] cursor-pointer disabled:opacity-50"
            >
              <X className="w-5 h-5" />
            </Dialog.Close>
          </div>

          <form onSubmit={handleSubmit} className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="supplier-company"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Firma Adı *
                </label>
                <input
                  id="supplier-company"
                  type="text"
                  required
                  minLength={2}
                  value={form.companyName}
                  onChange={(e) => update("companyName", e.target.value)}
                  placeholder="Örn: Ostim Oto Elektronik A.Ş."
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-contact"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Yetkili Adı *
                </label>
                <input
                  id="supplier-contact"
                  type="text"
                  required
                  minLength={2}
                  value={form.contactName}
                  onChange={(e) => update("contactName", e.target.value)}
                  placeholder="Örn: Ahmet Yılmaz"
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-email"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Giriş E-postası *
                </label>
                <input
                  id="supplier-email"
                  type="email"
                  required
                  autoComplete="off"
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  placeholder="tedarikci@firma.com"
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-password"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  {mode === "create"
                    ? "Şifre *"
                    : "Şifre (değiştirmek isterseniz)"}
                </label>
                <div className="relative">
                  <input
                    id="supplier-password"
                    type={showPassword ? "text" : "password"}
                    required={mode === "create"}
                    minLength={8}
                    autoComplete="new-password"
                    value={form.password}
                    onChange={(e) => update("password", e.target.value)}
                    placeholder={
                      mode === "create" ? "En az 8 karakter" : "Değişmeyecekse boş bırakın"
                    }
                    className={`${INPUT} pr-11`}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Şifreyi gizle" : "Şifreyi göster"}
                    className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 active:scale-[0.97] cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <div>
                <label
                  htmlFor="supplier-phone"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Telefon *
                </label>
                <input
                  id="supplier-phone"
                  type="tel"
                  required
                  minLength={10}
                  value={form.phone}
                  onChange={(e) => update("phone", e.target.value)}
                  placeholder="0 (5xx) xxx xx xx"
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-city"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Şehir *
                </label>
                <input
                  id="supplier-city"
                  type="text"
                  required
                  minLength={2}
                  value={form.city}
                  onChange={(e) => update("city", e.target.value)}
                  placeholder="Örn: Ankara"
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-district"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  İlçe
                </label>
                <input
                  id="supplier-district"
                  type="text"
                  value={form.district}
                  onChange={(e) => update("district", e.target.value)}
                  placeholder="Örn: Ostim"
                  className={INPUT}
                />
              </div>

              <div>
                <label
                  htmlFor="supplier-tax"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Vergi No
                </label>
                <input
                  id="supplier-tax"
                  type="text"
                  value={form.taxNumber}
                  onChange={(e) => update("taxNumber", e.target.value)}
                  placeholder="Örn: 1234567890"
                  className={INPUT}
                />
              </div>

              <div className="sm:col-span-2">
                <label
                  htmlFor="supplier-iban"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  IBAN
                </label>
                <input
                  id="supplier-iban"
                  type="text"
                  value={form.iban}
                  onChange={(e) => update("iban", e.target.value)}
                  placeholder="TR00 0000 0000 0000 0000 0000 00"
                  className={`${INPUT} font-mono`}
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-navy-900 cursor-pointer">
              <input
                type="checkbox"
                checked={form.isApproved}
                onChange={(e) => update("isApproved", e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-orange-500 focus:ring-orange-500/30 cursor-pointer"
              />
              Onaylı
            </label>

            {formError && (
              <p
                role="alert"
                className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-semibold text-rose-800"
              >
                {formError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={submitting}
                className="px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold active:scale-[0.97] cursor-pointer disabled:opacity-50"
              >
                Vazgeç
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-60 disabled:cursor-wait"
              >
                {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {submitting
                    ? "Kaydediliyor..."
                    : mode === "create"
                      ? "Tedarikçiyi Kaydet"
                      : "Değişiklikleri Kaydet"}
                </span>
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
