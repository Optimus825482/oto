/** Inquiry/Order kayıtlarından müşteri listesi türetir (ayrı Customer tablosu yoktur). */

export interface CustomerSourceInquiry {
  code: string;
  customerName: string | null;
  customerPhone: string;
  customerEmail: string | null;
  partCode: string | null;
  status: string;
  createdAt: Date;
  order: {
    orderNo: string;
    customerPrice: number;
    status: string;
    paymentStatus: string;
    invoiceType: string;
    taxInfoJson: unknown;
  } | null;
}

export interface CustomerSummary {
  key: string;
  name: string | null;
  phone: string;
  email: string | null;
  isB2B: boolean;
  inquiryCount: number;
  orderCount: number;
  totalRevenue: number;
  firstSeenAt: string;
  lastActivityAt: string;
  history: {
    code: string;
    partCode: string | null;
    status: string;
    createdAt: string;
    orderNo: string | null;
    amount: number | null;
  }[];
}

/** Telefonu karşılaştırma anahtarına çevirir (son 10 hane: 0532… / +90532… aynı kişi). */
export function normalizePhoneKey(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  return digits.length > 10 ? digits.slice(-10) : digits;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function aggregateCustomers(
  inquiries: readonly CustomerSourceInquiry[],
  historyLimit = 50
): CustomerSummary[] {
  const map = new Map<string, CustomerSummary>();

  // En yeniden eskiye işle: ilk görülen ad/e-posta en güncel olandır.
  const sorted = [...inquiries].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime()
  );

  for (const inq of sorted) {
    const key = normalizePhoneKey(inq.customerPhone) || `code:${inq.code}`;
    let c = map.get(key);
    if (!c) {
      c = {
        key,
        name: null,
        phone: inq.customerPhone,
        email: null,
        isB2B: false,
        inquiryCount: 0,
        orderCount: 0,
        totalRevenue: 0,
        firstSeenAt: inq.createdAt.toISOString(),
        lastActivityAt: inq.createdAt.toISOString(),
        history: [],
      };
      map.set(key, c);
    }
    c.name ??= inq.customerName?.trim() || null;
    c.email ??= inq.customerEmail?.trim() || null;
    c.inquiryCount += 1;
    c.firstSeenAt = inq.createdAt.toISOString(); // sıra yeniden eskiye → sonuncu en eski

    const order = inq.order;
    if (order) {
      c.orderCount += 1;
      const counted =
        order.paymentStatus !== "PENDING" &&
        order.paymentStatus !== "REFUNDED" &&
        order.status !== "CANCELLED";
      if (counted) c.totalRevenue = round2(c.totalRevenue + order.customerPrice);
      if (order.invoiceType === "CORPORATE" || order.taxInfoJson) c.isB2B = true;
    }
    if (c.history.length < historyLimit) {
      c.history.push({
        code: inq.code,
        partCode: inq.partCode,
        status: inq.status,
        createdAt: inq.createdAt.toISOString(),
        orderNo: order?.orderNo ?? null,
        amount: order ? order.customerPrice : null,
      });
    }
  }

  return [...map.values()].sort(
    (a, b) => b.lastActivityAt.localeCompare(a.lastActivityAt)
  );
}
