"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Package } from "lucide-react";
import { PART_CATEGORIES } from "@/types/domain";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";

interface StockItem {
  id: string;
  oemCode: string;
  brand: string;
  category: string;
  quantity: number;
  condition: string;
  notes: string | null;
}

const EMPTY = {
  oemCode: "",
  brand: "",
  category: "ECU",
  quantity: "1",
  condition: "İkinci El — Test Garantili",
  notes: "",
};

const FIELD =
  "mt-1 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-500/20";
const BUTTON =
  "rounded-xl px-4 py-2.5 text-sm font-bold transition-transform duration-150 active:scale-[0.97] disabled:opacity-60 cursor-pointer";

export default function StockPage() {
  const [items, setItems] = useState<StockItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(EMPTY);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/stock", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setItems(data.items);
    } catch {
      setError("Stok listesi alınamadı.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  function set(key: keyof typeof EMPTY, value: string) {
    setForm((prev) => ({ ...prev, [key]: value }));
  }

  function reset() {
    setForm(EMPTY);
    setEditingId(null);
    setError(null);
  }

  async function send(url: string, method: string, body?: unknown) {
    setSaving(true);
    setError(null);
    try {
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: body ? JSON.stringify(body) : undefined,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error || "İşlem tamamlanamadı.");
        return false;
      }
      await load();
      return true;
    } catch {
      setError("Bağlantı hatası oluştu.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const ok = await send(
      editingId ? `/api/admin/stock/${editingId}` : "/api/admin/stock",
      editingId ? "PATCH" : "POST",
      { ...form, quantity: Number(form.quantity) }
    );
    if (ok) reset();
  }

  async function handleDelete(item: StockItem) {
    if (!window.confirm(`${item.oemCode} stok kaydı silinsin mi?`)) return;
    const ok = await send(`/api/admin/stock/${item.id}`, "DELETE");
    if (ok && editingId === item.id) reset();
  }

  function edit(item: StockItem) {
    setEditingId(item.id);
    setForm({
      oemCode: item.oemCode,
      brand: item.brand,
      category: item.category,
      quantity: String(item.quantity),
      condition: item.condition,
      notes: item.notes ?? "",
    });
    window.scrollTo({ top: 0 });
  }

  const q = query.trim().toLocaleLowerCase("tr");
  const visible = items.filter(
    (i) =>
      !q ||
      [i.oemCode, i.brand, i.notes ?? ""].some((v) => v.toLocaleLowerCase("tr").includes(q))
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin/urunler" label="Ürün & Stok" />
        <AdminBreadcrumb
          items={[
            { label: "İçerik Yönetimi" },
            { label: "Ürün & Stok", href: "/admin/urunler" },
            { label: "Beyin Stoğu" },
          ]}
        />
      </div>

      <div>
        <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
          <Package className="w-6 h-6 text-orange-500" />
          <span>Beyin Stoğu</span>
        </h1>
        <p className="mt-1 text-sm text-slate-500">
          Elinizdeki parçalar. Adedi 0&apos;dan büyük olanlar sitede &quot;stokta var&quot; görünür;
          fiyat gösterilmez.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3"
      >
        <label className="text-xs font-semibold text-slate-600">
          OEM / Beyin No
          <input required minLength={3} value={form.oemCode} onChange={(e) => set("oemCode", e.target.value)} className={FIELD} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Marka
          <input required value={form.brand} onChange={(e) => set("brand", e.target.value)} className={FIELD} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Kategori
          <select value={form.category} onChange={(e) => set("category", e.target.value)} className={FIELD}>
            {PART_CATEGORIES.map((c) => (
              <option key={c.code} value={c.code}>{c.label}</option>
            ))}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Adet
          <input type="number" min={0} step={1} required value={form.quantity} onChange={(e) => set("quantity", e.target.value)} className={FIELD} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Durum
          <input required value={form.condition} onChange={(e) => set("condition", e.target.value)} className={FIELD} />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Not
          <input value={form.notes} onChange={(e) => set("notes", e.target.value)} className={FIELD} />
        </label>
        <div className="sm:col-span-2 lg:col-span-3 flex flex-wrap items-center gap-2">
          <button type="submit" disabled={saving} className={`${BUTTON} bg-orange-500 text-white`}>
            {editingId ? "Güncelle" : "Stoğa Ekle"}
          </button>
          {editingId && (
            <button type="button" onClick={reset} className={`${BUTTON} border border-slate-200 text-slate-700`}>
              Vazgeç
            </button>
          )}
          {error && <p role="alert" className="text-sm font-medium text-rose-600">{error}</p>}
        </div>
      </form>

      <input
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="OEM, marka veya not ara"
        className={`${FIELD} sm:max-w-sm`}
      />

      {loading ? (
        <p className="text-sm text-slate-500">Yükleniyor...</p>
      ) : visible.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
          {items.length === 0 ? "Stokta henüz kayıt yok." : "Aramayla eşleşen kayıt yok."}
        </div>
      ) : (
        <ul className="rounded-2xl border border-slate-200 bg-white divide-y divide-slate-100">
          {visible.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 p-4">
              <div className="min-w-0 flex-1">
                <p className="font-mono text-sm font-bold text-navy-900 break-all">{item.oemCode}</p>
                <p className="text-xs text-slate-600 break-words">
                  {item.brand} • {PART_CATEGORIES.find((c) => c.code === item.category)?.label ?? item.category} • {item.condition}
                  {item.notes ? ` • ${item.notes}` : ""}
                </p>
              </div>
              <span className={`rounded-full px-2.5 py-1 text-xs font-bold ${item.quantity > 0 ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-500"}`}>
                {item.quantity} adet
              </span>
              <div className="flex gap-2">
                <button type="button" onClick={() => edit(item)} className={`${BUTTON} border border-slate-200 text-navy-900`}>
                  Düzenle
                </button>
                <button type="button" disabled={saving} onClick={() => handleDelete(item)} className={`${BUTTON} text-rose-600 hover:bg-rose-50`}>
                  Sil
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
