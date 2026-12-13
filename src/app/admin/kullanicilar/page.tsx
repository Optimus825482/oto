"use client";

import React, { useCallback, useEffect, useState } from "react";
import { CheckCircle2, KeyRound, Loader2, Plus, RefreshCw, Trash2, UserCog, X } from "lucide-react";
import { AdminBackLink } from "@/components/admin/AdminBackLink";
import { AdminBreadcrumb } from "@/components/admin/AdminBreadcrumb";
import { useLiveRefresh } from "@/lib/useLiveRefresh";

type StaffRole = "ADMIN" | "OPERATOR" | "TECHNICIAN";

interface UserRow {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  role: StaffRole;
  isActive: boolean;
  createdAt: string;
}

type Feedback = { type: "success" | "error"; text: string };

const INPUT =
  "w-full px-3 py-2 rounded-xl border border-slate-200 text-base sm:text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-orange-500/30 focus:border-orange-500";
const PRIMARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold shadow-xs transition-[background-color,transform] duration-150 active:scale-[0.97] disabled:opacity-50 cursor-pointer";
const SECONDARY_BTN =
  "inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-navy-900 text-sm font-semibold transition-colors disabled:opacity-50 cursor-pointer active:scale-[0.97]";

const ROLE_LABELS: Record<StaffRole, string> = {
  ADMIN: "Sistem Yöneticisi",
  OPERATOR: "Operasyon Uzmanı",
  TECHNICIAN: "Test Teknisyeni",
};

export default function UsersPage() {
  const [users, setUsers] = useState<UserRow[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [tempCredential, setTempCredential] = useState<{
    email: string;
    password: string;
  } | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({ fullName: "", email: "", phone: "", role: "OPERATOR" as StaffRole });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async (silent = false) => {
    if (silent) setRefreshing(true);
    else setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || "Kullanıcılar yüklenemedi.");
        return;
      }
      setUsers(json.users as UserRow[]);
      setCurrentUserId(json.currentUserId ?? null);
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
  useLiveRefresh(() => void load(true));

  async function patchUser(user: UserRow, body: Record<string, unknown>, okText: string) {
    setBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "İşlem başarısız." });
        return;
      }
      if (json.tempPassword) {
        setTempCredential({ email: user.email, password: json.tempPassword });
      }
      setFeedback({ type: "success", text: okText });
      await load(true);
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  async function removeUser(user: UserRow) {
    if (!window.confirm(`${user.fullName} kullanıcısını silmek istediğinize emin misiniz?`)) return;
    setBusyId(user.id);
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE" });
      const json = await res.json();
      if (!res.ok) {
        setFeedback({ type: "error", text: json.error || "Kullanıcı silinemedi." });
        return;
      }
      setFeedback({ type: "success", text: `${user.fullName} silindi.` });
      await load(true);
    } catch {
      setFeedback({ type: "error", text: "Sunucu ile bağlantı kurulamadı." });
    } finally {
      setBusyId(null);
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName: form.fullName,
          email: form.email,
          phone: form.phone || null,
          role: form.role,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setFormError(json.error || "Kullanıcı eklenemedi.");
        return;
      }
      setTempCredential({ email: json.user.email, password: json.tempPassword });
      setFeedback({ type: "success", text: `${json.user.fullName} eklendi.` });
      setShowForm(false);
      setForm({ fullName: "", email: "", phone: "", role: "OPERATOR" });
      await load(true);
    } catch {
      setFormError("Sunucu ile bağlantı kurulamadı.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <AdminBackLink href="/admin" label="Kontrol Paneli" />
        <AdminBreadcrumb
          items={[{ label: "Kontrol Paneli", href: "/admin" }, { label: "Kullanıcılar" }]}
        />
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-navy-900 flex items-center gap-2.5">
            <UserCog className="w-6 h-6 text-orange-500" />
            <span>Kullanıcılar</span>
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Panel kullanıcıları: rol, aktiflik ve şifre yönetimi. Yalnızca sistem yöneticileri erişebilir.
          </p>
        </div>
        <div className="flex flex-wrap gap-2 self-start sm:self-auto">
          <button type="button" onClick={() => void load(true)} disabled={refreshing} className={SECONDARY_BTN}>
            <RefreshCw className={`w-4 h-4 text-orange-500 ${refreshing ? "animate-spin" : ""}`} />
            <span>Yenile</span>
          </button>
          <button type="button" onClick={() => setShowForm((v) => !v)} className={PRIMARY_BTN}>
            <Plus className="w-4 h-4" />
            <span>Yeni Kullanıcı</span>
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
            <X className="w-4 h-4 shrink-0 mt-0.5" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {tempCredential && (
        <div role="alert" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <p className="font-bold">Geçici şifre (yalnızca şimdi gösterilir)</p>
          <p className="mt-1">
            {tempCredential.email} ·{" "}
            <code className="rounded bg-white px-2 py-0.5 font-mono font-bold select-all">
              {tempCredential.password}
            </code>
          </p>
          <p className="mt-1 text-xs">Kullanıcıya güvenli bir kanaldan iletin ve ilk girişte değiştirmesini isteyin.</p>
          <button type="button" onClick={() => setTempCredential(null)} className="mt-2 text-xs font-semibold underline cursor-pointer">
            Kapat
          </button>
        </div>
      )}

      {showForm && (
        <form onSubmit={handleCreate} className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="u-name" className="block text-xs font-bold text-navy-900 mb-1">Ad Soyad</label>
              <input id="u-name" required value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={INPUT} />
            </div>
            <div>
              <label htmlFor="u-email" className="block text-xs font-bold text-navy-900 mb-1">E-posta</label>
              <input id="u-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={INPUT} />
            </div>
            <div>
              <label htmlFor="u-phone" className="block text-xs font-bold text-navy-900 mb-1">Telefon (isteğe bağlı)</label>
              <input id="u-phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={INPUT} />
            </div>
            <div>
              <label htmlFor="u-role" className="block text-xs font-bold text-navy-900 mb-1">Rol</label>
              <select id="u-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffRole })} className={`${INPUT} bg-white cursor-pointer`}>
                {(Object.keys(ROLE_LABELS) as StaffRole[]).map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                ))}
              </select>
            </div>
          </div>
          {formError && <p className="text-sm text-rose-700">{formError}</p>}
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowForm(false)} className={SECONDARY_BTN}>Vazgeç</button>
            <button type="submit" disabled={submitting} className={PRIMARY_BTN}>
              {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
              <span>Ekle ve geçici şifre üret</span>
            </button>
          </div>
        </form>
      )}

      {error && (
        <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      <section className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200">
              <th className="px-4 py-3">Kullanıcı</th>
              <th className="px-4 py-3">Rol</th>
              <th className="px-4 py-3">Durum</th>
              <th className="px-4 py-3 text-right">İşlemler</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">Yükleniyor...</td></tr>
            ) : users.length === 0 ? (
              <tr><td colSpan={4} className="px-4 py-8 text-center text-slate-500">Kullanıcı bulunamadı.</td></tr>
            ) : (
              users.map((u) => {
                const isSelf = u.id === currentUserId;
                const busy = busyId === u.id;
                return (
                  <tr key={u.id} className="border-b border-slate-100 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-navy-900">
                        {u.fullName} {isSelf && <span className="text-[11px] text-orange-600">(siz)</span>}
                      </p>
                      <p className="text-xs text-slate-500">{u.email}{u.phone ? ` · ${u.phone}` : ""}</p>
                    </td>
                    <td className="px-4 py-3">
                      <select
                        aria-label={`${u.fullName} rolü`}
                        value={u.role}
                        disabled={busy}
                        onChange={(e) => void patchUser(u, { role: e.target.value }, `${u.fullName} rolü güncellendi.`)}
                        className="px-2 py-1.5 rounded-lg border border-slate-200 bg-white text-xs cursor-pointer"
                      >
                        {(Object.keys(ROLE_LABELS) as StaffRole[]).map((r) => (
                          <option key={r} value={r}>{ROLE_LABELS[r]}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-bold ${
                          u.isActive
                            ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                            : "bg-slate-100 text-slate-600 border-slate-200"
                        }`}
                      >
                        {u.isActive ? "Aktif" : "Pasif"}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => void patchUser(u, { isActive: !u.isActive }, `${u.fullName} ${u.isActive ? "pasifleştirildi" : "aktifleştirildi"}.`)}
                          className={SECONDARY_BTN + " !px-3 !py-1.5 !text-xs"}
                        >
                          {u.isActive ? "Pasifleştir" : "Aktifleştir"}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            if (window.confirm(`${u.fullName} için yeni geçici şifre üretilsin mi?`)) {
                              void patchUser(u, { resetPassword: true }, `${u.fullName} şifresi sıfırlandı.`);
                            }
                          }}
                          className={SECONDARY_BTN + " !px-3 !py-1.5 !text-xs"}
                        >
                          <KeyRound className="w-3.5 h-3.5" />
                          <span>Şifre Sıfırla</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy || isSelf}
                          onClick={() => void removeUser(u)}
                          aria-label={`${u.fullName} sil`}
                          className={SECONDARY_BTN + " !px-3 !py-1.5 !text-xs text-rose-700"}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </section>
    </div>
  );
}
