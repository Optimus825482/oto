"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Clock3,
  Loader2,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { CsvDownloadButton } from "@/components/admin/CsvDownloadButton";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { formatTRY } from "@/types/domain";

type ExpenseCategory = "OPERASYON" | "KARGO" | "KOMISYON" | "TEST" | "DIGER";
type PaymentMethod = "BANK" | "CASH" | "CARD";
type ExpenseStatus = "PAID" | "PENDING";

interface ExpenseRow {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  expenseDate: string;
  description: string | null;
  supplierId: string | null;
  supplierName: string | null;
  paymentMethod: PaymentMethod;
  status: ExpenseStatus;
  invoiceNo: string | null;
  createdAt: string;
  updatedAt: string;
}

interface SupplierOption {
  id: string;
  companyName: string;
}

interface ExpensesResponse {
  items: ExpenseRow[];
  total: number;
  page: number;
  totalPages: number;
  totals: { paid: number; pending: number; count: number };
}

interface ExpenseFormState {
  title: string;
  amount: string;
  expenseDate: string;
  category: ExpenseCategory;
  supplierId: string;
  paymentMethod: PaymentMethod;
  status: ExpenseStatus;
  invoiceNo: string;
  description: string;
}

type Feedback = { type: "success" | "error"; text: string };

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";

const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 cursor-pointer";

const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.97]";

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  OPERASYON: "Operasyon",
  KARGO: "Kargo",
  KOMISYON: "Komisyon",
  TEST: "Test",
  DIGER: "Diğer",
};

const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  BANK: "Banka",
  CASH: "Nakit",
  CARD: "Kart",
};

const STATUS_LABELS: Record<ExpenseStatus, string> = {
  PAID: "Ödendi",
  PENDING: "Bekliyor",
};

const STATUS_CLASSES: Record<ExpenseStatus, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  PENDING: "bg-amber-50 text-amber-700 border-amber-200",
};

const dateFormatter = new Intl.DateTimeFormat("tr-TR", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

function toDateInputValue(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(
    date.getDate()
  ).padStart(2, "0")}`;
}

function todayValue(): string {
  return toDateInputValue(new Date());
}

function monthStartValue(): string {
  const now = new Date();
  return toDateInputValue(new Date(now.getFullYear(), now.getMonth(), 1));
}

function formatDate(value: string): string {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : dateFormatter.format(date);
}

function formatRange(from: string, to: string): string {
  const format = (value: string) => value.split("-").reverse().join(".");
  if (from && to) return `${format(from)} – ${format(to)}`;
  if (from) return `${format(from)} sonrası`;
  if (to) return `${format(to)} öncesi`;
  return "Tüm zamanlar";
}

function emptyForm(): ExpenseFormState {
  return {
    title: "",
    amount: "",
    expenseDate: todayValue(),
    category: "OPERASYON",
    supplierId: "",
    paymentMethod: "BANK",
    status: "PAID",
    invoiceNo: "",
    description: "",
  };
}

export default function ExpensesPage() {
  const [data, setData] = useState<ExpensesResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const [q, setQ] = useState("");
  const [debouncedQ, setDebouncedQ] = useState("");
  const [category, setCategory] = useState<"ALL" | ExpenseCategory>("ALL");
  const [status, setStatus] = useState<"ALL" | ExpenseStatus>("ALL");
  const [from, setFrom] = useState(monthStartValue);
  const [to, setTo] = useState(todayValue);
  const [page, setPage] = useState(1);

  const [suppliers, setSuppliers] = useState<SupplierOption[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ExpenseRow | null>(null);
  const [form, setForm] = useState<ExpenseFormState>(emptyForm);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const titleInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQ(q.trim()), 350);
    return () => clearTimeout(timer);
  }, [q]);

  const load = useCallback(
    async (silent = false) => {
      if (silent) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      try {
        const params = new URLSearchParams();
        if (debouncedQ) params.set("q", debouncedQ);
        if (category !== "ALL") params.set("category", category);
        if (status !== "ALL") params.set("status", status);
        if (from) params.set("from", from);
        if (to) params.set("to", to);
        params.set("page", String(page));
        params.set("limit", "20");

        const res = await fetch(`/api/admin/expenses?${params.toString()}`, {
          cache: "no-store",
        });
        const json = await res.json();
        if (!res.ok) {
          setError(json.error || "Giderler yüklenemedi.");
          return;
        }
        setData(json as ExpensesResponse);
        setError(null);
      } catch {
        setError("Sunucu ile bağlantı kurulamadı.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [debouncedQ, category, status, from, to, page]
  );

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/admin/suppliers?limit=200", { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (!cancelled && json) {
          setSuppliers((json.suppliers ?? []) as SupplierOption[]);
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return;
    titleInputRef.current?.focus();
  }, [modalOpen]);

  function updateForm<K extends keyof ExpenseFormState>(
    key: K,
    value: ExpenseFormState[K]
  ) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function openCreate() {
    setEditing(null);
    setForm(emptyForm());
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(row: ExpenseRow) {
    setEditing(row);
    setForm({
      title: row.title,
      amount: String(row.amount),
      expenseDate: toDateInputValue(new Date(row.expenseDate)),
      category: row.category,
      supplierId: row.supplierId ?? "",
      paymentMethod: row.paymentMethod,
      status: row.status,
      invoiceNo: row.invoiceNo ?? "",
      description: row.description ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function closeModal() {
    if (submitting) return;
    setModalOpen(false);
    setEditing(null);
  }

  function clearFilters() {
    setQ("");
    setDebouncedQ("");
    setCategory("ALL");
    setStatus("ALL");
    setFrom("");
    setTo("");
    setPage(1);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();

    const title = form.title.trim();
    if (title.length < 2) {
      setFormError("Gider başlığı en az 2 karakter olmalıdır.");
      return;
    }
    const amount = Number(form.amount.replace(",", "."));
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Tutar 0'dan büyük bir sayı olmalıdır.");
      return;
    }
    if (!form.expenseDate) {
      setFormError("Gider tarihi zorunludur.");
      return;
    }

    const isEdit = Boolean(editing);
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch(
        isEdit ? `/api/admin/expenses/${editing!.id}` : "/api/admin/expenses",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title,
            amount,
            expenseDate: form.expenseDate,
            category: form.category,
            paymentMethod: form.paymentMethod,
            status: form.status,
            supplierId: form.supplierId || null,
            invoiceNo: form.invoiceNo.trim() || null,
            description: form.description.trim() || null,
          }),
        }
      );
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Gider kaydedilemedi.");
        return;
      }
      setFeedback({
        type: "success",
        text: isEdit
          ? `"${title}" gideri güncellendi.`
          : `"${title}" gideri eklendi.`,
      });
      setModalOpen(false);
      setEditing(null);
      if (!isEdit && page !== 1) {
        setPage(1);
      } else {
        await load(true);
      }
    } catch {
      setFormError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  async function toggleStatus(row: ExpenseRow) {
    const next: ExpenseStatus = row.status === "PAID" ? "PENDING" : "PAID";
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/expenses/${row.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: next }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: json.error || "Gider durumu güncellenemedi.",
        });
        return;
      }
      setFeedback({
        type: "success",
        text: `"${row.title}" ${next === "PAID" ? "ödenen" : "bekleyen"} olarak işaretlendi.`,
      });
      await load(true);
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleDelete(row: ExpenseRow) {
    if (
      !window.confirm(`"${row.title}" giderini silmek istediğinize emin misiniz?`)
    ) {
      return;
    }
    setBusyId(row.id);
    try {
      const res = await fetch(`/api/admin/expenses/${row.id}`, {
        method: "DELETE",
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Gider silinemedi." });
        return;
      }
      setFeedback({ type: "success", text: `"${row.title}" gideri silindi.` });
      if (data && data.items.length === 1 && page > 1) {
        setPage(page - 1);
      } else {
        await load(true);
      }
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  const items = data?.items ?? [];
  const totals = data?.totals ?? { paid: 0, pending: 0, count: 0 };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/muhasebe" label="Muhasebe Özeti" />
        <AdminBreadcrumb
          items={[
            { label: "Ön Muhasebe", href: "/admin/muhasebe" },
            { label: "Giderler" },
          ]}
        />
      </div>

      {/* Başlık */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Receipt className="w-6 h-6 text-orange-500" />
            <span>Giderler</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Operasyonel giderler, ödeme durumları ve tedarikçi bazlı takip.
          </p>
        </div>

        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void load(true)}
            disabled={refreshing}
            aria-label="Giderleri yenile"
            className={SECONDARY_BTN}
          >
            <RefreshCw
              className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`}
            />
            <span>Yenile</span>
          </button>
          <CsvDownloadButton type="expenses" from={from} to={to} />
          <button type="button" onClick={openCreate} className={PRIMARY_BTN}>
            <Plus className="w-4 h-4" />
            <span>Yeni Gider</span>
          </button>
        </div>
      </div>

      {/* KPI kartları */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Toplam Gider
            </p>
            <Wallet className="w-4 h-4 text-orange-500 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-navy-900 mt-1">
            {data ? formatTRY(totals.paid + totals.pending) : "—"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formatRange(from, to)} · {totals.count} kayıt
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Ödenen
            </p>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-emerald-600 mt-1">
            {data ? formatTRY(totals.paid) : "—"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Ödendi olarak işaretli giderler
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              Bekleyen
            </p>
            <Clock3 className="w-4 h-4 text-amber-600 shrink-0" />
          </div>
          <p className="text-2xl font-extrabold tabular-nums text-amber-600 mt-1">
            {data ? formatTRY(totals.pending) : "—"}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Ödeme bekleyen giderler
          </p>
        </div>
      </section>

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
            <X className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Filtreler */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label
              htmlFor="expense-search"
              className="block text-xs font-bold text-navy-900 mb-1"
            >
              Ara
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                id="expense-search"
                type="text"
                value={q}
                onChange={(e) => {
                  setQ(e.target.value);
                  setPage(1);
                }}
                placeholder="Başlık, fatura no, açıklama, tedarikçi..."
                className={`${INPUT} pl-9`}
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="expense-category-filter"
              className="block text-xs font-bold text-navy-900 mb-1"
            >
              Kategori
            </label>
            <select
              id="expense-category-filter"
              value={category}
              onChange={(e) => {
                setCategory(e.target.value as "ALL" | ExpenseCategory);
                setPage(1);
              }}
              className={`${INPUT} bg-white cursor-pointer`}
            >
              <option value="ALL">Tümü</option>
              {(Object.keys(CATEGORY_LABELS) as ExpenseCategory[]).map((key) => (
                <option key={key} value={key}>
                  {CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="expense-status-filter"
              className="block text-xs font-bold text-navy-900 mb-1"
            >
              Durum
            </label>
            <select
              id="expense-status-filter"
              value={status}
              onChange={(e) => {
                setStatus(e.target.value as "ALL" | ExpenseStatus);
                setPage(1);
              }}
              className={`${INPUT} bg-white cursor-pointer`}
            >
              <option value="ALL">Tümü</option>
              <option value="PAID">Ödendi</option>
              <option value="PENDING">Bekliyor</option>
            </select>
          </div>

          <div>
            <label
              htmlFor="expense-from"
              className="block text-xs font-bold text-navy-900 mb-1"
            >
              Başlangıç
            </label>
            <input
              id="expense-from"
              type="date"
              value={from}
              max={to || undefined}
              onChange={(e) => {
                setFrom(e.target.value);
                setPage(1);
              }}
              className={INPUT}
            />
          </div>

          <div>
            <label
              htmlFor="expense-to"
              className="block text-xs font-bold text-navy-900 mb-1"
            >
              Bitiş
            </label>
            <input
              id="expense-to"
              type="date"
              value={to}
              min={from || undefined}
              onChange={(e) => {
                setTo(e.target.value);
                setPage(1);
              }}
              className={INPUT}
            />
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={clearFilters}
            className="text-xs font-bold text-slate-600 hover:text-navy-900 underline underline-offset-2 cursor-pointer"
          >
            Filtreleri temizle
          </button>
        </div>
      </section>

      {error && (
        <div
          role="alert"
          className="rounded-xl px-4 py-3 text-sm font-medium border bg-rose-50 text-rose-900 border-rose-200"
        >
          {error}
        </div>
      )}

      {/* Tablo / kart listesi */}
      <section className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <h2 className="text-sm font-bold text-navy-900">
            Gider Kayıtları ({data?.total ?? 0})
          </h2>
        </div>

        {loading && !data ? (
          <div className="p-8 text-center text-sm text-slate-500">
            Giderler yükleniyor...
          </div>
        ) : error && !data ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm font-medium text-rose-800">{error}</p>
            <button
              type="button"
              onClick={() => void load()}
              className={PRIMARY_BTN}
            >
              <RefreshCw className="w-4 h-4" />
              <span>Tekrar Dene</span>
            </button>
          </div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center space-y-3">
            <p className="text-sm text-slate-500">
              Seçili filtrelerle eşleşen gider bulunamadı.
            </p>
            <button type="button" onClick={openCreate} className={PRIMARY_BTN}>
              <Plus className="w-4 h-4" />
              <span>Yeni Gider Ekle</span>
            </button>
          </div>
        ) : (
          <>
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4">Tarih</th>
                    <th className="py-3 px-4">Başlık</th>
                    <th className="py-3 px-4">Kategori</th>
                    <th className="py-3 px-4">Tedarikçi</th>
                    <th className="py-3 px-4">Ödeme</th>
                    <th className="py-3 px-4 text-right">Tutar</th>
                    <th className="py-3 px-4">Durum</th>
                    <th className="py-3 px-4 text-right">İşlem</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {items.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                        {formatDate(row.expenseDate)}
                      </td>
                      <td className="py-3 px-4 max-w-[240px]">
                        <p className="font-semibold text-navy-900 truncate">
                          {row.title}
                        </p>
                        {row.invoiceNo && (
                          <p className="text-[11px] text-slate-500 truncate">
                            Fatura: {row.invoiceNo}
                          </p>
                        )}
                        {row.description && (
                          <p className="text-[11px] text-slate-500 truncate">
                            {row.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-4">
                        <span className="inline-flex px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700 whitespace-nowrap">
                          {CATEGORY_LABELS[row.category] ?? row.category}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-700">
                        {row.supplierName ?? "—"}
                      </td>
                      <td className="py-3 px-4 text-slate-700 whitespace-nowrap">
                        {PAYMENT_LABELS[row.paymentMethod] ?? row.paymentMethod}
                      </td>
                      <td className="py-3 px-4 text-right font-bold tabular-nums text-navy-900 whitespace-nowrap">
                        {formatTRY(row.amount)}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-bold whitespace-nowrap ${STATUS_CLASSES[row.status]}`}
                        >
                          {STATUS_LABELS[row.status] ?? row.status}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleStatus(row)}
                            disabled={busyId === row.id}
                            title={
                              row.status === "PAID"
                                ? "Bekleyen olarak işaretle"
                                : "Ödenen olarak işaretle"
                            }
                            aria-label={
                              row.status === "PAID"
                                ? "Bekleyen olarak işaretle"
                                : "Ödenen olarak işaretle"
                            }
                            className={`p-2 rounded-lg border border-slate-200 hover:bg-slate-100 cursor-pointer active:scale-[0.97] disabled:opacity-50 ${
                              row.status === "PAID"
                                ? "text-amber-600"
                                : "text-emerald-600"
                            }`}
                          >
                            {row.status === "PAID" ? (
                              <Clock3 className="w-4 h-4" />
                            ) : (
                              <CheckCircle2 className="w-4 h-4" />
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(row)}
                            title="Düzenle"
                            aria-label="Gideri düzenle"
                            className="p-2 rounded-lg border border-slate-200 hover:bg-slate-100 text-slate-600 cursor-pointer active:scale-[0.97]"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDelete(row)}
                            disabled={busyId === row.id}
                            title="Sil"
                            aria-label="Gideri sil"
                            className="p-2 rounded-lg border border-slate-200 hover:bg-rose-50 text-rose-600 cursor-pointer active:scale-[0.97] disabled:opacity-50"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobil kartlar */}
            <div className="md:hidden divide-y divide-slate-100">
              {items.map((row) => (
                <div key={row.id} className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-bold text-navy-900 truncate">
                        {row.title}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {formatDate(row.expenseDate)}
                        {row.supplierName ? ` · ${row.supplierName}` : ""}
                      </p>
                    </div>
                    <p className="font-extrabold tabular-nums text-navy-900 whitespace-nowrap">
                      {formatTRY(row.amount)}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <span className="inline-flex px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                      {CATEGORY_LABELS[row.category] ?? row.category}
                    </span>
                    <span className="inline-flex px-2 py-0.5 rounded-md border border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-700">
                      {PAYMENT_LABELS[row.paymentMethod] ?? row.paymentMethod}
                    </span>
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-md border text-[11px] font-bold ${STATUS_CLASSES[row.status]}`}
                    >
                      {STATUS_LABELS[row.status] ?? row.status}
                    </span>
                  </div>

                  {(row.invoiceNo || row.description) && (
                    <p className="text-[11px] text-slate-500">
                      {row.invoiceNo ? `Fatura: ${row.invoiceNo}` : ""}
                      {row.invoiceNo && row.description ? " · " : ""}
                      {row.description ?? ""}
                    </p>
                  )}

                  <div className="grid grid-cols-3 gap-2">
                    <button
                      type="button"
                      onClick={() => void toggleStatus(row)}
                      disabled={busyId === row.id}
                      className="inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer active:scale-[0.97] disabled:opacity-50"
                    >
                      {row.status === "PAID" ? (
                        <Clock3 className="w-3.5 h-3.5" />
                      ) : (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      )}
                      <span>{row.status === "PAID" ? "Bekleyen" : "Ödenen"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(row)}
                      className="inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border border-slate-200 text-[11px] font-bold text-slate-700 hover:bg-slate-100 cursor-pointer active:scale-[0.97]"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Düzenle</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(row)}
                      disabled={busyId === row.id}
                      className="inline-flex items-center justify-center gap-1.5 px-2 py-2 rounded-xl border border-rose-200 text-[11px] font-bold text-rose-600 hover:bg-rose-50 cursor-pointer active:scale-[0.97] disabled:opacity-50"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Sil</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Sayfalama */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-slate-200 px-4 py-3">
              <p className="text-xs text-slate-500">
                {data
                  ? `${data.total} kayıt · Sayfa ${data.page} / ${data.totalPages}`
                  : "—"}
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                  disabled={page <= 1 || refreshing}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Önceki
                </button>
                <button
                  type="button"
                  onClick={() => setPage((prev) => prev + 1)}
                  disabled={
                    !data || page >= data.totalPages || refreshing
                  }
                  className="px-3 py-1.5 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-100 cursor-pointer active:scale-[0.97] disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Sonraki
                </button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* Gider formu modalı */}
      <Dialog.Root
        open={modalOpen}
        onOpenChange={(open) => {
          if (!open) closeModal();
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
                  {editing ? "Gideri Düzenle" : "Yeni Gider"}
                </Dialog.Title>
                <p className="text-[11px] text-white/70 mt-0.5">
                  {editing
                    ? "Kayıt bilgilerini güncelleyin."
                    : "Operasyonel gider kaydı oluşturun."}
                </p>
              </div>
              <Dialog.Close
                disabled={submitting}
                aria-label="Kapat"
                className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer disabled:opacity-50"
              >
                <X className="w-5 h-5" />
              </Dialog.Close>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              <div>
                <label
                  htmlFor="expense-title"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Başlık *
                </label>
                <input
                  id="expense-title"
                  ref={titleInputRef}
                  type="text"
                  required
                  maxLength={160}
                  value={form.title}
                  onChange={(e) => updateForm("title", e.target.value)}
                  placeholder="Örn. Kargo faturası, sunucu kirası..."
                  className={INPUT}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="expense-amount"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Tutar (₺) *
                  </label>
                  <input
                    id="expense-amount"
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    required
                    value={form.amount}
                    onChange={(e) => updateForm("amount", e.target.value)}
                    placeholder="0,00"
                    className={INPUT}
                  />
                </div>

                <div>
                  <label
                    htmlFor="expense-date"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Tarih *
                  </label>
                  <input
                    id="expense-date"
                    type="date"
                    required
                    value={form.expenseDate}
                    onChange={(e) => updateForm("expenseDate", e.target.value)}
                    className={INPUT}
                  />
                </div>

                <div>
                  <label
                    htmlFor="expense-category"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Kategori *
                  </label>
                  <select
                    id="expense-category"
                    value={form.category}
                    onChange={(e) =>
                      updateForm("category", e.target.value as ExpenseCategory)
                    }
                    className={`${INPUT} bg-white cursor-pointer`}
                  >
                    {(Object.keys(CATEGORY_LABELS) as ExpenseCategory[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {CATEGORY_LABELS[key]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="expense-supplier"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Tedarikçi
                  </label>
                  <select
                    id="expense-supplier"
                    value={form.supplierId}
                    onChange={(e) => updateForm("supplierId", e.target.value)}
                    className={`${INPUT} bg-white cursor-pointer`}
                  >
                    <option value="">Tedarikçi seçilmedi</option>
                    {suppliers.map((supplier) => (
                      <option key={supplier.id} value={supplier.id}>
                        {supplier.companyName}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="expense-payment"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Ödeme Yöntemi *
                  </label>
                  <select
                    id="expense-payment"
                    value={form.paymentMethod}
                    onChange={(e) =>
                      updateForm("paymentMethod", e.target.value as PaymentMethod)
                    }
                    className={`${INPUT} bg-white cursor-pointer`}
                  >
                    {(Object.keys(PAYMENT_LABELS) as PaymentMethod[]).map(
                      (key) => (
                        <option key={key} value={key}>
                          {PAYMENT_LABELS[key]}
                        </option>
                      )
                    )}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="expense-status"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Durum *
                  </label>
                  <select
                    id="expense-status"
                    value={form.status}
                    onChange={(e) =>
                      updateForm("status", e.target.value as ExpenseStatus)
                    }
                    className={`${INPUT} bg-white cursor-pointer`}
                  >
                    <option value="PAID">Ödendi</option>
                    <option value="PENDING">Bekliyor</option>
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="expense-invoice"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Fatura No
                  </label>
                  <input
                    id="expense-invoice"
                    type="text"
                    maxLength={60}
                    value={form.invoiceNo}
                    onChange={(e) => updateForm("invoiceNo", e.target.value)}
                    placeholder="Opsiyonel"
                    className={INPUT}
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="expense-description"
                  className="block text-xs font-bold text-navy-900 mb-1"
                >
                  Açıklama
                </label>
                <textarea
                  id="expense-description"
                  rows={3}
                  maxLength={1000}
                  value={form.description}
                  onChange={(e) => updateForm("description", e.target.value)}
                  placeholder="Not ekleyin..."
                  className={INPUT}
                />
              </div>

              {formError && (
                <p
                  role="alert"
                  className="rounded-xl px-4 py-3 text-sm font-medium border bg-rose-50 text-rose-900 border-rose-200"
                >
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting}
                  className={SECONDARY_BTN}
                >
                  Vazgeç
                </button>
                <button type="submit" disabled={submitting} className={PRIMARY_BTN}>
                  {submitting ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Plus className="w-4 h-4" />
                  )}
                  <span>
                    {submitting
                      ? "Kaydediliyor..."
                      : editing
                        ? "Güncelle"
                        : "Kaydet"}
                  </span>
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
