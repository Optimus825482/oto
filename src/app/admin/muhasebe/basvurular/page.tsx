"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Loader2,
  Mail,
  MapPin,
  Phone,
  RefreshCw,
  XCircle,
} from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface SupplierApplicationRow {
  id: string;
  companyName: string;
  contactName: string;
  phone: string;
  email: string | null;
  city: string;
  district: string | null;
  vehicleTypes: string[];
  specialtyBrands: string[];
  monthlyStock: string | null;
  note: string | null;
  status: string;
  createdAt: string;
}

function StatusBadge({ status }: { status: string }) {
  if (status === "APPROVED") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Onaylandı
      </span>
    );
  }
  if (status === "REJECTED") {
    return (
      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200">
        <XCircle className="w-3.5 h-3.5" />
        Reddedildi
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
      Beklemede
    </span>
  );
}

function formatDateTR(iso: string) {
  try {
    return new Intl.DateTimeFormat("tr-TR", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export default function SupplierApplicationsPage() {
  const [applications, setApplications] = useState<SupplierApplicationRow[]>([]);
  const [loadingApps, setLoadingApps] = useState(true);
  const [busyAppKey, setBusyAppKey] = useState<string | null>(null);
  const [appsFeedback, setAppsFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadApplications = useCallback(async () => {
    setLoadingApps(true);
    try {
      const res = await fetch("/api/admin/applications", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setApplications(data.applications ?? []);
      }
    } finally {
      setLoadingApps(false);
    }
  }, []);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  async function handleUpdateApplicationStatus(
    id: string,
    status: "APPROVED" | "REJECTED" | "PENDING"
  ) {
    setBusyAppKey(id);
    setAppsFeedback(null);
    try {
      const res = await fetch("/api/admin/applications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAppsFeedback({
          type: "error",
          text: data.error || "Başvuru durumu güncellenemedi.",
        });
        return;
      }
      setApplications((prev) =>
        prev.map((item) => (item.id === id ? { ...item, status } : item))
      );
      setAppsFeedback({
        type: "success",
        text:
          status === "APPROVED"
            ? "Başvuru onaylandı."
            : status === "REJECTED"
            ? "Başvuru reddedildi."
            : "Başvuru beklemede durumuna alındı.",
      });
    } catch {
      setAppsFeedback({
        type: "error",
        text: "Durum güncellenirken bir hata oluştu.",
      });
    } finally {
      setBusyAppKey(null);
    }
  }

  const pendingCount = applications.filter((a) => a.status === "PENDING").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/muhasebe" label="Muhasebe Özeti" />
        <AdminBreadcrumb
          items={[
            { label: "Ön Muhasebe", href: "/admin/muhasebe" },
            { label: "Başvurular" },
          ]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <ClipboardList className="w-6 h-6 text-orange-500" />
            <span>Başvurular</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Yeni tedarikçi başvurularını inceleyin ve onaylayın.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void loadApplications()}
          disabled={loadingApps}
          aria-label="Başvuruları yenile"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer disabled:opacity-50 self-start sm:self-auto"
        >
          <RefreshCw
            className={`w-4 h-4 text-orange-500 ${loadingApps ? "animate-spin" : ""}`}
          />
          <span>Listeyi Yenile</span>
        </button>
      </div>

      {appsFeedback && (
        <div
          role="status"
          className={`rounded-xl px-4 py-3 text-sm font-medium border ${
            appsFeedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {appsFeedback.text}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3 bg-slate-50/70">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-navy-900">
              Tedarikçi Başvuruları
            </span>
            <span className="px-2 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-700">
              {applications.length}
            </span>
          </div>
          {pendingCount > 0 && (
            <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-700">
              {pendingCount} Yeni
            </span>
          )}
        </div>

        <div className="p-6">
          {loadingApps ? (
            <div className="py-12 flex items-center justify-center gap-2 text-slate-500 text-sm">
              <Loader2 className="w-4 h-4 animate-spin text-orange-500" />
              <span>Başvurular yükleniyor...</span>
            </div>
          ) : applications.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Henüz tedarikçi başvurusu bulunmuyor.
            </div>
          ) : (
            <div className="space-y-4">
              {applications.map((app) => {
                const busy = busyAppKey === app.id;
                return (
                  <div
                    key={app.id}
                    className="rounded-2xl border border-slate-200 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 hover:border-slate-300 transition-colors"
                  >
                    <div className="space-y-2 min-w-0">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <h3 className="font-bold text-base text-navy-950">
                          {app.companyName}
                        </h3>
                        <StatusBadge status={app.status} />
                        <span className="text-xs text-slate-500">
                          {formatDateTR(app.createdAt)}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-slate-600">
                        <span className="font-medium text-navy-900">
                          Yetkili: {app.contactName}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-slate-400" />
                          {app.phone}
                        </span>
                        {app.email && (
                          <span className="inline-flex items-center gap-1">
                            <Mail className="w-3.5 h-3.5 text-slate-400" />
                            {app.email}
                          </span>
                        )}
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400" />
                          {app.city}
                          {app.district ? ` / ${app.district}` : ""}
                        </span>
                        {app.monthlyStock && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 font-medium">
                            Aylık Stok: {app.monthlyStock}
                          </span>
                        )}
                      </div>

                      {app.vehicleTypes.length > 0 && (
                        <p className="text-xs text-slate-600">
                          Araç tipi:{" "}
                          <span className="font-semibold text-navy-900">
                            {app.vehicleTypes.join(", ")}
                          </span>
                        </p>
                      )}

                      {app.specialtyBrands.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {app.specialtyBrands.map((b) => (
                            <span
                              key={b}
                              className="px-2 py-0.5 rounded-md bg-navy-950/5 text-navy-900 text-[11px] font-semibold"
                            >
                              {b}
                            </span>
                          ))}
                        </div>
                      )}

                      {app.note && (
                        <p className="text-xs text-slate-600 bg-slate-50 rounded-lg px-3 py-2 border border-slate-100">
                          {app.note}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={busy || app.status === "APPROVED"}
                        onClick={() =>
                          handleUpdateApplicationStatus(app.id, "APPROVED")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Onayla</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy || app.status === "REJECTED"}
                        onClick={() =>
                          handleUpdateApplicationStatus(app.id, "REJECTED")
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-40 disabled:active:scale-100 cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        <span>Reddet</span>
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
