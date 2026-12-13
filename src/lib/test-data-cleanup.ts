import { prisma } from "./db";
import { CLEANUP_CATEGORIES } from "./test-data-cleanup-meta";

/**
 * Test / örnek veri temizleme.
 * Asla dokunulmayanlar: SystemSetting (ayarlar, anahtarlar), SiteContent, AuditLog,
 * CatalogPart (Parça Arşivi), ADMIN kullanıcılar, InvoiceSequence (yalnız sipariş
 * kalmadığında sıfırlanır).
 */
export const DEMO_EMAILS = [
  "lab@otobeyinpazari.com",
  "tedarikci1@otobeyinpazari.com",
  "tedarikci2@otobeyinpazari.com",
  "tedarikci3@otobeyinpazari.com",
  "tedarikci4@otobeyinpazari.com",
];

export type CleanupKey = (typeof CLEANUP_CATEGORIES)[number]["key"];
export const CLEANUP_KEYS = CLEANUP_CATEGORIES.map((c) => c.key) as CleanupKey[];

export const CONFIRM_PHRASE = "TEST VERİLERİNİ SİL";

export interface CleanupPreview {
  counts: Record<CleanupKey, number>;
  details: Record<string, number>;
  /** Gerçek (mock olmayan, başarılı) ödeme / canlı e-fatura: silinmeden önce ayrıca onay ister. */
  real: { payments: number; invoices: number };
  protectedInfo: string[];
}

export async function getCleanupPreview(): Promise<CleanupPreview> {
  const [
    inquiries, orders, offers, payments, refunds, testLab, ledger,
    notifications, analytics, supApps, b2bApps, resets, otps, rate,
    demoUsers, expenses, products, realPayments, realInvoices,
  ] = await Promise.all([
    prisma.inquiry.count(),
    prisma.order.count(),
    prisma.supplierOffer.count(),
    prisma.payment.count(),
    prisma.paymentRefund.count(),
    prisma.testLabRecord.count(),
    prisma.supplierLedgerEntry.count(),
    prisma.notificationLog.count(),
    prisma.analyticsEvent.count(),
    prisma.supplierApplication.count(),
    prisma.b2BApplication.count(),
    prisma.passwordResetToken.count(),
    prisma.phoneVerification.count(),
    prisma.rateLimitBucket.count(),
    prisma.user.count({ where: { email: { in: DEMO_EMAILS }, role: { not: "ADMIN" } } }),
    prisma.expense.count(),
    prisma.product.count(),
    prisma.payment.count({ where: { status: "SUCCESS", provider: { not: "mock" } } }),
    prisma.order.count({ where: { invoiceNo: { not: null }, invoiceIsSandbox: false } }),
  ]);
  return {
    counts: {
      inquiries,
      notifications,
      analytics,
      applications: supApps + b2bApps,
      ephemeral: resets + otps + rate,
      demoUsers,
      expenses,
      products,
    },
    details: { orders, offers, payments, refunds, testLab, ledger },
    real: { payments: realPayments, invoices: realInvoices },
    protectedInfo: [
      "Sistem ayarları ve entegrasyon anahtarları",
      "Sayfa içerikleri ve bakım modu ayarı",
      "Yönetici (ADMIN) kullanıcılar ve müşteri hesapları",
      "Parça Arşivi / OEM kataloğu",
      "Denetim kaydı",
    ],
  };
}

export async function runCleanup(keys: CleanupKey[]): Promise<Record<string, number>> {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_PROD_CLEANUP !== "true"
  ) {
    throw new Error(
      "Test verisi temizleme production ortamında güvenlik kilidi nedeniyle kapalıdır."
    );
  }
  const sel = new Set(keys);
  const deleted: Record<string, number> = {};

  if (sel.has("demoUsers") && !sel.has("inquiries")) {
    const blocking = await prisma.order.count({
      where: { supplier: { user: { email: { in: DEMO_EMAILS } } } },
    });
    if (blocking > 0) {
      throw new Error(
        "Demo tedarikçilere bağlı siparişler var; demo hesapları silmek için talep/sipariş temizliğini de seçin."
      );
    }
  }

  await prisma.$transaction(
    async (tx) => {
      if (sel.has("inquiries")) {
        deleted.ledger = (await tx.supplierLedgerEntry.deleteMany({})).count;
        // Order, Payment, PaymentRefund, TestLabRecord, SupplierOffer cascade ile silinir.
        deleted.inquiries = (await tx.inquiry.deleteMany({})).count;
        await tx.supplierProfile.updateMany({
          data: { balance: 0, totalDelivered: 0, defectCount: 0 },
        });
        await tx.invoiceSequence.deleteMany({});
      }
      if (sel.has("notifications")) {
        deleted.notifications = (await tx.notificationLog.deleteMany({})).count;
      }
      if (sel.has("analytics")) {
        deleted.analytics = (await tx.analyticsEvent.deleteMany({})).count;
      }
      if (sel.has("applications")) {
        deleted.supplierApplications = (await tx.supplierApplication.deleteMany({})).count;
        deleted.b2bApplications = (await tx.b2BApplication.deleteMany({})).count;
      }
      if (sel.has("ephemeral")) {
        deleted.passwordResets = (await tx.passwordResetToken.deleteMany({})).count;
        deleted.phoneVerifications = (await tx.phoneVerification.deleteMany({})).count;
        deleted.rateLimits = (await tx.rateLimitBucket.deleteMany({})).count;
      }
      if (sel.has("expenses")) {
        deleted.expenses = (await tx.expense.deleteMany({})).count;
      }
      if (sel.has("products")) {
        deleted.products = (await tx.product.deleteMany({})).count;
      }
      if (sel.has("demoUsers")) {
        deleted.demoUsers = (
          await tx.user.deleteMany({
            where: { email: { in: DEMO_EMAILS }, role: { not: "ADMIN" } },
          })
        ).count;
      }
    },
    { timeout: 60_000 }
  );
  return deleted;
}
