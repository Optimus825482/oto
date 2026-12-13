export const CLEANUP_CATEGORIES = [
  {
    key: "inquiries",
    label: "Talepler, teklifler, siparişler, ödemeler, iadeler, test lab kayıtları, tedarikçi cari hareketleri",
    defaultOn: true,
  },
  { key: "notifications", label: "Bildirim (SMS/e-posta) kayıtları", defaultOn: true },
  { key: "analytics", label: "Ziyaretçi analitik olayları", defaultOn: true },
  { key: "applications", label: "Tedarikçi ve bayi başvuruları", defaultOn: true },
  { key: "ephemeral", label: "OTP, şifre sıfırlama kodları ve rate-limit sayaçları", defaultOn: true },
  { key: "demoUsers", label: "Demo hesaplar (seed: lab@ ve tedarikci1-4@otobeyinpazari.com)", defaultOn: true },
  { key: "expenses", label: "Giderler (muhasebe)", defaultOn: false },
  { key: "products", label: "Vitrin ürünleri (tümü) — gerçek ürünleriniz varsa seçmeyin", defaultOn: false },
] as const;

