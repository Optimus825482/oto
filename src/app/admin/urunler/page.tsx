"use client";

import React, {
  startTransition,
  useCallback,
  useEffect,
  useOptimistic,
  useState,
} from "react";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ImageIcon,
  Loader2,
  Pencil,
  Plus,
  Search,
  Star,
  Store,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { PART_CATEGORIES, formatTRY } from "@/types/domain";
import { compressImageToDataUrl } from "@/lib/image-client";
import AdminDataTable, {
  type AdminTableColumn,
} from "@/components/admin/AdminDataTable";
import { setProductFlag } from "./actions";

interface ProductRow {
  id: string;
  name: string;
  slug: string;
  oemCode: string | null;
  brand: string;
  model: string | null;
  category: string;
  description: string | null;
  price: number;
  comparePrice: number | null;
  stockQty: number;
  condition: string;
  imageUrls: string[];
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
}

interface ProductFormState {
  name: string;
  oemCode: string;
  brand: string;
  model: string;
  category: string;
  description: string;
  price: string;
  comparePrice: string;
  stockQty: string;
  condition: string;
  sortOrder: string;
  isFeatured: boolean;
  isActive: boolean;
}

const MAX_IMAGES = 4;
const PAGE_LIMIT = 100;

const EMPTY_FORM: ProductFormState = {
  name: "",
  oemCode: "",
  brand: "",
  model: "",
  category: "ECU",
  description: "",
  price: "",
  comparePrice: "",
  stockQty: "1",
  condition: "Test Garantili",
  sortOrder: "0",
  isFeatured: false,
  isActive: true,
};

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";

function categoryLabel(code: string): string {
  return PART_CATEGORIES.find((c) => c.code === code)?.label ?? code;
}

export default function AdminProductsPage() {
  const [items, setItems] = useState<ProductRow[]>([]);
  const [products, applyOptimistic] = useOptimistic(
    items,
    (
      state,
      change: { id: string; field: "isActive" | "isFeatured"; value: boolean }
    ) =>
      state.map((product) =>
        product.id === change.id
          ? { ...product, [change.field]: change.value }
          : product
      )
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [stats, setStats] = useState({
    totalAll: 0,
    activeCount: 0,
    featuredCount: 0,
    outOfStock: 0,
  });

  const [searchInput, setSearchInput] = useState("");
  const [query, setQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "inactive">(
    "all"
  );

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [form, setForm] = useState<ProductFormState>(EMPTY_FORM);
  const [existingImages, setExistingImages] = useState<string[]>([]);
  const [newImages, setNewImages] = useState<string[]>([]);
  const [imageProcessing, setImageProcessing] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<ProductRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery((prev) => {
        if (prev !== searchInput) setPage(1);
        return searchInput;
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const loadProducts = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set("q", query.trim());
      if (categoryFilter) params.set("category", categoryFilter);
      if (statusFilter !== "all") params.set("status", statusFilter);
      params.set("page", String(page));
      params.set("limit", String(PAGE_LIMIT));

      const res = await fetch(`/api/admin/products?${params.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error || "Ürünler yüklenemedi.");
        return;
      }
      setItems(data.items ?? []);
      setTotal(data.total ?? 0);
      setTotalPages(data.totalPages ?? 1);
      setStats(data.stats ?? stats);
    } catch {
      setError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      if (!silent) setLoading(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query, categoryFilter, statusFilter, page]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  function openAddModal() {
    setEditing(null);
    setForm(EMPTY_FORM);
    setExistingImages([]);
    setNewImages([]);
    setImageError(null);
    setModalError(null);
    setModalOpen(true);
  }

  function openEditModal(product: ProductRow) {
    setEditing(product);
    setForm({
      name: product.name,
      oemCode: product.oemCode ?? "",
      brand: product.brand,
      model: product.model ?? "",
      category: product.category,
      description: product.description ?? "",
      price: String(product.price),
      comparePrice:
        product.comparePrice != null ? String(product.comparePrice) : "",
      stockQty: String(product.stockQty),
      condition: product.condition,
      sortOrder: String(product.sortOrder),
      isFeatured: product.isFeatured,
      isActive: product.isActive,
    });
    setExistingImages(product.imageUrls);
    setNewImages([]);
    setImageError(null);
    setModalError(null);
    setModalOpen(true);
  }

  async function handleImagesSelected(files: FileList | null) {
    if (!files) return;
    const remaining = MAX_IMAGES - (existingImages.length + newImages.length);
    if (remaining <= 0) {
      setImageError(`En fazla ${MAX_IMAGES} görsel yükleyebilirsiniz.`);
      return;
    }
    setImageError(null);
    setImageProcessing(true);
    const converted: string[] = [];
    try {
      for (const file of Array.from(files).slice(0, remaining)) {
        converted.push(await compressImageToDataUrl(file));
      }
      setNewImages((current) => [...current, ...converted]);
    } catch (err) {
      setImageError(
        err instanceof Error
          ? err.message
          : "Görseller işlenemedi. Başka fotoğraflar deneyin."
      );
    } finally {
      setImageProcessing(false);
    }
  }

  async function handleSave(event: React.FormEvent) {
    event.preventDefault();
    setModalError(null);

    if (!form.name.trim() || !form.brand.trim()) {
      setModalError("Ürün adı ve marka zorunludur.");
      return;
    }
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) {
      setModalError("Geçerli bir satış fiyatı giriniz.");
      return;
    }
    const stockQty = Number(form.stockQty);
    if (!Number.isInteger(stockQty) || stockQty < 0) {
      setModalError("Stok adedi 0 veya daha büyük tam sayı olmalıdır.");
      return;
    }
    const comparePrice = form.comparePrice.trim()
      ? Number(form.comparePrice)
      : null;
    if (comparePrice != null && (!Number.isFinite(comparePrice) || comparePrice <= 0)) {
      setModalError("Referans fiyat pozitif bir sayı olmalıdır.");
      return;
    }

    setSaving(true);
    try {
      const isEdit = Boolean(editing);
      const endpoint = isEdit
        ? `/api/admin/products/${editing!.id}`
        : "/api/admin/products";
      const payload = {
        name: form.name.trim(),
        oemCode: form.oemCode.trim() || undefined,
        brand: form.brand.trim(),
        model: form.model.trim() || undefined,
        category: form.category,
        description: form.description.trim() || undefined,
        price,
        comparePrice,
        stockQty,
        condition: form.condition.trim() || "Test Garantili",
        sortOrder: Number(form.sortOrder) || 0,
        isFeatured: form.isFeatured,
        isActive: form.isActive,
        keepImageUrls: existingImages,
        imageDataUrls: newImages.length > 0 ? newImages : undefined,
      };

      const res = await fetch(endpoint, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setModalError(data.error || "Ürün kaydedilemedi.");
        return;
      }

      setModalOpen(false);
      setFeedback({
        type: "success",
        text: isEdit
          ? `${form.name.trim()} güncellendi.`
          : `${form.name.trim()} ürün kataloğuna eklendi.`,
      });
      await loadProducts();
    } catch {
      setModalError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setSaving(false);
    }
  }

  function handleQuickToggle(
    product: ProductRow,
    field: "isActive" | "isFeatured"
  ) {
    const nextValue = !product[field];
    setBusyId(product.id);
    setFeedback(null);

    startTransition(async () => {
      applyOptimistic({ id: product.id, field, value: nextValue });
      try {
        const result = await setProductFlag(product.id, field, nextValue);
        if (!result.ok) {
          toast.error("Güncellenemedi");
          await loadProducts(true);
          return;
        }
        toast.success(
          field === "isActive"
            ? nextValue
              ? "Ürün vitrine alındı."
              : "Ürün vitrinden çıkarıldı."
            : nextValue
              ? "Ürün öne çıkarıldı."
              : "Ürün öne çıkanlardan çıkarıldı."
        );
        await loadProducts(true);
      } catch {
        toast.error("Güncellenemedi");
        await loadProducts(true);
      } finally {
        setBusyId(null);
      }
    });
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/products/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setFeedback({ type: "error", text: data.error || "Ürün silinemedi." });
        return;
      }
      setFeedback({
        type: "success",
        text: `${deleteTarget.name} katalogdan silindi.`,
      });
      setDeleteTarget(null);
      await loadProducts();
    } catch {
      setFeedback({ type: "error", text: "Silme sırasında bağlantı hatası oluştu." });
    } finally {
      setDeleting(false);
    }
  }

  const columns: AdminTableColumn<ProductRow>[] = [
    {
      accessorKey: "name",
      header: "Ürün",
      filterFn: "includesString",
      sortFn: "alphanumeric",
      cell: ({ row }) => {
        const product = row.original;
        return (
          <div className="flex items-center gap-3">
            {product.imageUrls[0] ? (
              <img
                src={product.imageUrls[0]}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 object-cover"
              />
            ) : (
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
                <ImageIcon className="h-4 w-4 text-slate-400" />
              </span>
            )}
            <div className="min-w-0">
              <p className="font-bold text-navy-900 truncate">
                {product.name}
              </p>
              <p className="text-xs text-slate-500 truncate">
                {product.brand}
                {product.model ? ` • ${product.model}` : ""}
                {product.oemCode ? ` • ${product.oemCode}` : ""}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      accessorKey: "category",
      header: "Kategori",
      filterFn: "includesString",
      sortFn: "alphanumeric",
      meta: {
        filterOptions: PART_CATEGORIES.map((category) => ({
          label: category.label,
          value: category.code,
        })),
      },
      cell: ({ row }) => (
        <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-bold text-slate-700">
          {categoryLabel(row.original.category)}
        </span>
      ),
    },
    {
      accessorKey: "price",
      header: "Fiyat",
      sortFn: "basic",
      enableColumnFilter: false,
      meta: { align: "right" },
      cell: ({ row }) => (
        <div>
          <p className="font-extrabold text-navy-900 tabular-nums">
            {formatTRY(row.original.price)}
          </p>
          {row.original.comparePrice != null && (
            <p className="text-xs text-slate-500 line-through tabular-nums">
              {formatTRY(row.original.comparePrice)}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "stockQty",
      header: "Stok",
      sortFn: "basic",
      enableColumnFilter: false,
      meta: { align: "center" },
      cell: ({ row }) => (
        <span
          className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold tabular-nums ${
            row.original.stockQty > 0
              ? "bg-emerald-50 text-emerald-700"
              : "bg-rose-50 text-rose-700"
          }`}
        >
          {row.original.stockQty > 0 ? row.original.stockQty : "Tükendi"}
        </span>
      ),
    },
    {
      id: "isFeatured",
      header: "Vitrin",
      meta: { align: "center" },
      cell: ({ row }) => {
        const product = row.original;
        return (
          <button
            type="button"
            onClick={() => handleQuickToggle(product, "isFeatured")}
            disabled={busyId === product.id}
            aria-label={
              product.isFeatured
                ? `${product.name} öne çıkanlardan çıkar`
                : `${product.name} öne çıkan yap`
            }
            aria-pressed={product.isFeatured}
            className={`rounded-lg p-1.5 cursor-pointer disabled:opacity-50 ${
              product.isFeatured
                ? "text-amber-500"
                : "text-slate-300 hover:text-amber-400"
            }`}
          >
            <Star
              className={`w-5 h-5 ${
                product.isFeatured ? "fill-amber-400" : ""
              }`}
            />
          </button>
        );
      },
    },
    {
      id: "isActive",
      header: "Durum",
      meta: { align: "center" },
      cell: ({ row }) => {
        const product = row.original;
        return (
          <button
            type="button"
            onClick={() => handleQuickToggle(product, "isActive")}
            disabled={busyId === product.id}
            role="switch"
            aria-checked={product.isActive}
            aria-label={`${product.name} vitrin durumu`}
            className={`relative inline-flex h-6 w-11 items-center rounded-full cursor-pointer disabled:opacity-50 ${
              product.isActive ? "bg-emerald-500" : "bg-slate-300"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 rounded-full bg-white shadow ${
                product.isActive ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </button>
        );
      },
    },
    {
      id: "actions",
      header: "İşlem",
      meta: { align: "right" },
      cell: ({ row }) => {
        const product = row.original;
        return (
          <div className="inline-flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => openEditModal(product)}
              aria-label={`${product.name} düzenle`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-orange-500 hover:text-orange-700 cursor-pointer"
            >
              <Pencil className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setDeleteTarget(product)}
              aria-label={`${product.name} sil`}
              className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:border-rose-500 hover:text-rose-700 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        );
      },
    },
  ];

  const imageTotal = existingImages.length + newImages.length;
  const showEmpty = !loading && products.length === 0;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <Store className="w-6 h-6 text-orange-600" />
            <span>Ürün Kataloğu</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Vitrinde satışa sunulan ürünler. Parça Arşivi yalnızca OEM/şase
            arama içindir; ürünler buradan yönetilir.
          </p>
        </div>
        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          Yeni Ürün
        </button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: "Toplam Ürün", value: stats.totalAll, hint: "katalogda" },
          { label: "Aktif", value: stats.activeCount, hint: "vitrinde" },
          { label: "Öne Çıkan", value: stats.featuredCount, hint: "vitrin" },
          { label: "Stokta Yok", value: stats.outOfStock, hint: "tükendi" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="bg-white rounded-2xl border border-slate-200 p-4"
          >
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
              {stat.label}
            </p>
            <p className="mt-1 text-2xl font-extrabold text-navy-900 tabular-nums">
              {stat.value}
            </p>
            <p className="text-[11px] text-slate-500">{stat.hint}</p>
          </div>
        ))}
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row md:items-center gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Ürün adı, OEM kodu veya marka ara..."
            aria-label="Ürünlerde ara"
            className={`${INPUT} pl-9`}
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => {
            setCategoryFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Kategori filtresi"
          className={`${INPUT} md:w-48`}
        >
          <option value="">Tüm Kategoriler</option>
          {PART_CATEGORIES.map((category) => (
            <option key={category.code} value={category.code}>
              {category.label}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as typeof statusFilter);
            setPage(1);
          }}
          aria-label="Durum filtresi"
          className={`${INPUT} md:w-40`}
        >
          <option value="all">Tümü</option>
          <option value="active">Aktif</option>
          <option value="inactive">Pasif</option>
        </select>
      </div>

      {feedback && (
        <div
          role="status"
          className={`rounded-xl border px-4 py-3 text-sm font-semibold ${
            feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800"
              : "bg-rose-50 border-rose-200 text-rose-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {/* Desktop table */}
      <div className="hidden xl:block bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <AdminDataTable<ProductRow>
          data={products}
          columns={columns}
          getRowId={(product) => product.id}
          loading={loading}
          emptyText='Bu filtreye uyan ürün yok. "Yeni Ürün" ile ekleyebilirsiniz.'
          height={560}
        />
      </div>

      {/* Mobile cards */}
      <div className="xl:hidden space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Ürünler yükleniyor...
          </div>
        ) : showEmpty ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-sm text-slate-500">
            Bu filtreye uyan ürün yok.
          </div>
        ) : (
          products.map((product) => (
            <article
              key={product.id}
              className="bg-white rounded-2xl border border-slate-200 p-4"
            >
              <div className="flex items-start gap-3">
                {product.imageUrls[0] ? (
                  <img
                    src={product.imageUrls[0]}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="h-16 w-16 shrink-0 rounded-xl border border-slate-200 object-cover"
                  />
                ) : (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50">
                    <ImageIcon className="h-5 w-5 text-slate-400" />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-navy-900">{product.name}</p>
                  <p className="text-xs text-slate-500">
                    {product.brand} • {categoryLabel(product.category)}
                  </p>
                  <div className="mt-1 flex items-baseline gap-2">
                    <span className="font-extrabold text-navy-900 tabular-nums">
                      {formatTRY(product.price)}
                    </span>
                    {product.comparePrice != null && (
                      <span className="text-xs text-slate-500 line-through tabular-nums">
                        {formatTRY(product.comparePrice)}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
                <span
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
                    product.stockQty > 0
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-rose-50 text-rose-700"
                  }`}
                >
                  {product.stockQty > 0
                    ? `Stok: ${product.stockQty}`
                    : "Tükendi"}
                </span>
                <button
                  type="button"
                  onClick={() => handleQuickToggle(product, "isActive")}
                  disabled={busyId === product.id}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    product.isActive
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-200 text-slate-700"
                  }`}
                >
                  {product.isActive ? "Vitrinde" : "Pasif"}
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickToggle(product, "isFeatured")}
                  disabled={busyId === product.id}
                  className={`rounded-full px-2.5 py-1 text-[11px] font-bold cursor-pointer disabled:opacity-50 ${
                    product.isFeatured
                      ? "bg-amber-100 text-amber-800"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {product.isFeatured ? "Öne Çıkan" : "Öne Çıkar"}
                </button>

                <div className="ml-auto inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditModal(product)}
                    aria-label="Düzenle"
                    className="rounded-lg border border-slate-200 p-2 text-slate-600"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(product)}
                    aria-label="Sil"
                    className="rounded-lg border border-slate-200 p-2 text-slate-600 hover:text-rose-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </article>
          ))
        )}
      </div>

      {/* Pagination */}
      {totalPages > 1 && (
        <nav
          aria-label="Ürün sayfaları"
          className="flex items-center justify-between gap-3"
        >
          <button
            type="button"
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page <= 1}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Önceki
          </button>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            Sayfa {page} / {totalPages} ({total} ürün)
          </span>
          <button
            type="button"
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page >= totalPages}
            className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            Sonraki
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}

      {/* Add / Edit modal */}
      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="product-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-3 backdrop-blur-xs"
          onClick={() => !saving && setModalOpen(false)}
        >
          <div
            className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 bg-navy-900 px-5 py-4 text-white">
              <h2
                id="product-modal-title"
                className="text-base font-extrabold"
              >
                {editing ? "Ürünü Düzenle" : "Yeni Ürün Ekle"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={saving}
                aria-label="Kapat"
                className="rounded-lg p-1.5 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form
              onSubmit={handleSave}
              className="overflow-y-auto p-5 space-y-4"
            >
              {/* Images */}
              <div>
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="product-images"
                    className="text-sm font-bold text-navy-900"
                  >
                    Ürün Görselleri
                  </label>
                  <span
                    className="text-xs font-semibold text-slate-500"
                    aria-live="polite"
                  >
                    {imageTotal}/{MAX_IMAGES}
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500">
                  İlk görsel vitrin kartında kapak olarak kullanılır.
                </p>

                <div className="mt-2 flex flex-wrap items-center gap-2">
                  {existingImages.map((url, index) => (
                    <div
                      key={url}
                      className="relative h-20 w-20 overflow-hidden rounded-xl border border-slate-200"
                    >
                      <img
                        src={url}
                        alt={`Ürün görseli ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setExistingImages((current) =>
                            current.filter((item) => item !== url)
                          )
                        }
                        aria-label={`Görsel ${index + 1} kaldır`}
                        className="absolute right-1 top-1 rounded-md bg-navy-950/80 p-1 text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {newImages.map((preview, index) => (
                    <div
                      key={`${preview.slice(0, 32)}-${index}`}
                      className="relative h-20 w-20 overflow-hidden rounded-xl border border-emerald-300"
                    >
                      <img
                        src={preview}
                        alt={`Yeni görsel ${index + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setNewImages((current) =>
                            current.filter((_, i) => i !== index)
                          )
                        }
                        aria-label={`Yeni görsel ${index + 1} kaldır`}
                        className="absolute right-1 top-1 rounded-md bg-navy-950/80 p-1 text-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}

                  {imageTotal < MAX_IMAGES && (
                    <label
                      htmlFor="product-images"
                      className="flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 text-slate-500 transition-[border-color,color] hover:border-orange-500 hover:text-orange-700"
                    >
                      {imageProcessing ? (
                        <Loader2 className="h-5 w-5 animate-spin" />
                      ) : (
                        <Camera className="h-5 w-5" />
                      )}
                      <span className="text-[10px] font-bold">
                        {imageProcessing ? "İşleniyor" : "Ekle"}
                      </span>
                    </label>
                  )}
                </div>

                <input
                  id="product-images"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="sr-only"
                  disabled={imageProcessing || imageTotal >= MAX_IMAGES}
                  onChange={(event) => {
                    void handleImagesSelected(event.target.files);
                    event.target.value = "";
                  }}
                />

                {imageError && (
                  <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">
                    {imageError}
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="product-name"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Ürün Adı *
                  </label>
                  <input
                    id="product-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, name: e.target.value }))
                    }
                    placeholder="Örn: EDC16CP31 Motor Beyni — Test Onaylı"
                    className={INPUT}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-oem"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    OEM / Parça Numarası
                  </label>
                  <input
                    id="product-oem"
                    type="text"
                    value={form.oemCode}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, oemCode: e.target.value }))
                    }
                    placeholder="Örn: A646 150 00 00"
                    className={`${INPUT} font-mono`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-category"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Kategori
                  </label>
                  <select
                    id="product-category"
                    value={form.category}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, category: e.target.value }))
                    }
                    className={INPUT}
                  >
                    {PART_CATEGORIES.map((category) => (
                      <option key={category.code} value={category.code}>
                        {category.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="product-brand"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Marka *
                  </label>
                  <input
                    id="product-brand"
                    type="text"
                    required
                    value={form.brand}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, brand: e.target.value }))
                    }
                    placeholder="Örn: Mercedes-Benz"
                    className={INPUT}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-model"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Uyumlu Araç / Model
                  </label>
                  <input
                    id="product-model"
                    type="text"
                    value={form.model}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, model: e.target.value }))
                    }
                    placeholder="Örn: Vito / Sprinter 2.2 CDI"
                    className={INPUT}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-price"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Satış Fiyatı (₺) *
                  </label>
                  <input
                    id="product-price"
                    type="number"
                    min="0"
                    step="0.01"
                    required
                    value={form.price}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, price: e.target.value }))
                    }
                    className={`${INPUT} tabular-nums`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-compare"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Referans Fiyat (üstü çizili)
                  </label>
                  <input
                    id="product-compare"
                    type="number"
                    min="0"
                    step="0.01"
                    value={form.comparePrice}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, comparePrice: e.target.value }))
                    }
                    className={`${INPUT} tabular-nums`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-stock"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Stok Adedi
                  </label>
                  <input
                    id="product-stock"
                    type="number"
                    min="0"
                    step="1"
                    value={form.stockQty}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, stockQty: e.target.value }))
                    }
                    className={`${INPUT} tabular-nums`}
                  />
                </div>

                <div>
                  <label
                    htmlFor="product-condition"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Durum
                  </label>
                  <input
                    id="product-condition"
                    type="text"
                    value={form.condition}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, condition: e.target.value }))
                    }
                    className={INPUT}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label
                    htmlFor="product-description"
                    className="block text-xs font-bold text-navy-900 mb-1"
                  >
                    Açıklama
                  </label>
                  <textarea
                    id="product-description"
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, description: e.target.value }))
                    }
                    placeholder="Ürünün durumu, test süreci ve uyumluluğu hakkında kısa açıklama"
                    className={INPUT}
                  />
                </div>

                <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-navy-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isFeatured}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, isFeatured: e.target.checked }))
                      }
                      className="h-4 w-4 accent-orange-500"
                    />
                    Öne çıkan ürün
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-navy-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.isActive}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, isActive: e.target.checked }))
                      }
                      className="h-4 w-4 accent-orange-500"
                    />
                    Vitrinde aktif
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold text-navy-900">
                    Sıra
                    <input
                      type="number"
                      min="0"
                      value={form.sortOrder}
                      onChange={(e) =>
                        setForm((f) => ({ ...f, sortOrder: e.target.value }))
                      }
                      className="w-20 rounded-lg border border-slate-200 px-2 py-1 text-xs tabular-nums"
                    />
                  </label>
                </div>
              </div>

              {modalError && (
                <p
                  role="alert"
                  className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800"
                >
                  {modalError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  disabled={saving}
                  className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
                >
                  Vazgeç
                </button>
                <button
                  type="submit"
                  disabled={saving || imageProcessing}
                  className="inline-flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-bold text-white shadow-xs transition-[background-color,transform] duration-150 hover:bg-orange-700 active:scale-[0.97] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <CheckCircle2 className="w-4 h-4" />
                  )}
                  <span>
                    {saving
                      ? "Kaydediliyor..."
                      : editing
                        ? "Değişiklikleri Kaydet"
                        : "Ürünü Ekle"}
                  </span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete confirmation */}
      {deleteTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-product-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-navy-950/60 p-4 backdrop-blur-xs"
          onClick={() => !deleting && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50">
                <AlertTriangle className="h-5 w-5 text-rose-600" />
              </span>
              <div>
                <h2
                  id="delete-product-title"
                  className="text-base font-extrabold text-navy-900"
                >
                  Ürünü sil
                </h2>
                <p className="mt-1 text-sm text-slate-600">
                  <strong>{deleteTarget.name}</strong> kalıcı olarak
                  silinecek. Bu işlem geri alınamaz.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                className="rounded-xl border border-slate-200 px-4 py-2.5 text-sm font-bold text-slate-700 cursor-pointer"
              >
                Vazgeç
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {deleting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2 className="w-4 h-4" />
                )}
                <span>{deleting ? "Siliniyor..." : "Evet, Sil"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
