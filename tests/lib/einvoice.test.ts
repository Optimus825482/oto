import { describe, expect, it, vi } from "vitest";
import {
  buildBuyer,
  computeInvoiceAmounts,
  createGenericRestEInvoiceProvider,
  EInvoiceConflictError,
  EInvoiceProviderError,
  formatInvoiceNo,
  invoiceSeriesFor,
  issueInvoiceInTransaction,
  resolveEInvoiceProvider,
  validateSeller,
  type EInvoiceSeller,
} from "@/lib/adapters/einvoice";

type IssueTx = Parameters<typeof issueInvoiceInTransaction>[0];
const envOf = (values: Record<string, string> = {}) => values as unknown as NodeJS.ProcessEnv;

const seller: EInvoiceSeller = {
  legalTitle: "Örnek Otomotiv Ltd. Şti.",
  taxOffice: "İkitelli",
  taxNumber: "1234567890",
  address: "İkitelli OSB / İstanbul",
  phone: "0850 000 00 00",
  email: "",
};

const buyer = {
  name: "Ali Veli",
  isCorporate: false,
  taxNumber: null,
  taxOffice: null,
  address: "Kadıköy / İstanbul",
  phone: "5320000000",
  email: null,
};

/** Bellek içi sahte transaction: sayaç + sipariş güncellemesi. */
function fakeTx(options: { orderAlreadyInvoiced?: boolean } = {}) {
  const counters = new Map<string, number>();
  const updates: unknown[] = [];
  const tx = {
    invoiceSequence: {
      upsert: vi.fn(async ({ where }: { where: { id: string } }) => {
        const next = (counters.get(where.id) ?? 0) + 1;
        counters.set(where.id, next);
        return { id: where.id, lastValue: next, updatedAt: new Date() };
      }),
    },
    order: {
      updateMany: vi.fn(async (args: unknown) => {
        updates.push(args);
        return { count: options.orderAlreadyInvoiced ? 0 : 1 };
      }),
    },
  };
  return { tx: tx as unknown as IssueTx, counters, updates };
}

describe("e-fatura satıcı doğrulama", () => {
  it("rejects when Firma Bilgileri tax fields are missing", () => {
    const result = validateSeller({
      companyLegalTitle: "",
      companyTaxOffice: "",
      companyTaxNumber: "123",
      companyAddress: "İstanbul Adres",
      companyPhone: "",
      companyEmail: "",
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.missing).toEqual(["Ticari Unvan", "Vergi Dairesi", "VKN/TCKN (10 veya 11 hane)"]);
    }
  });

  it("accepts a complete seller and strips spaces from VKN", () => {
    const result = validateSeller({
      companyLegalTitle: seller.legalTitle,
      companyTaxOffice: seller.taxOffice,
      companyTaxNumber: "123 456 7890",
      companyAddress: seller.address,
      companyPhone: seller.phone,
      companyEmail: "",
    });
    expect(result.ok && result.seller.taxNumber).toBe("1234567890");
  });

  it("requires title + VKN for corporate buyers", () => {
    const base = {
      invoiceType: "CORPORATE" as const,
      customerName: "X",
      customerPhone: null,
      customerEmail: null,
      deliveryAddress: null,
    };
    expect(buildBuyer({ ...base, taxInfoJson: null }).ok).toBe(false);
    const ok = buildBuyer({
      ...base,
      taxInfoJson: { companyTitle: "ABC A.Ş.", taxNumber: "1111111111", taxOffice: "Kadıköy" },
    });
    expect(ok.ok && ok.buyer.name).toBe("ABC A.Ş.");
  });
});

describe("e-fatura numara ve tutar", () => {
  it("formats GİB style 16 char numbers", () => {
    expect(formatInvoiceNo("OBP", 2026, 1)).toBe("OBP2026000000001");
    expect(formatInvoiceNo("OBP", 2026, 1)).toHaveLength(16);
    expect(() => formatInvoiceNo("ob", 2026, 1)).toThrow();
  });

  it("splits KDV from the gross total", () => {
    expect(computeInvoiceAmounts(1200)).toEqual({
      subtotal: 1000,
      kdvAmount: 200,
      totalAmount: 1200,
      kdvRate: 20,
    });
  });

  it("uses a separate TSL series for sandbox drafts", () => {
    expect(invoiceSeriesFor(true, envOf())).toBe("TSL");
    expect(invoiceSeriesFor(false, envOf())).toBe("OBP");
    expect(invoiceSeriesFor(false, envOf({ EINVOICE_SERIES: "abc" }))).toBe("ABC");
  });
});

describe("e-fatura sağlayıcı seçimi", () => {
  it("falls back to sandbox with a visible warning when keys are missing", () => {
    const none = resolveEInvoiceProvider(envOf());
    expect(none.provider.isSandbox).toBe(true);
    expect(none.warning).toMatch(/TASLAK/);

    const noKey = resolveEInvoiceProvider(envOf({
      EINVOICE_PROVIDER: "generic-rest",
      EINVOICE_API_URL: "https://example.test",
    }));
    expect(noKey.provider.isSandbox).toBe(true);
    expect(noKey.warning).toMatch(/eksik/);
  });

  it("uses the REST integrator when URL and key exist", () => {
    const resolved = resolveEInvoiceProvider(envOf({
      EINVOICE_PROVIDER: "generic-rest",
      EINVOICE_API_URL: "https://example.test",
      EINVOICE_API_KEY: "k",
    }));
    expect(resolved.provider.isSandbox).toBe(false);
    expect(resolved.provider.name).toBe("generic-rest");
    expect(resolved.warning).toBeNull();
  });
});

describe("issueInvoiceInTransaction", () => {
  it("issues sequential, non-random sandbox draft numbers", async () => {
    const { tx, updates } = fakeTx();
    const { provider, warning } = resolveEInvoiceProvider(envOf());
    const now = new Date("2026-06-01T10:00:00Z");
    const common = {
      orderNo: "OBP-1",
      invoiceType: "INDIVIDUAL" as const,
      totalAmount: 1200,
      seller,
      buyer,
      provider,
      warning,
      now,
      env: envOf(),
    };
    const first = await issueInvoiceInTransaction(tx, { ...common, orderId: "a" });
    const second = await issueInvoiceInTransaction(tx, { ...common, orderId: "b" });
    expect(first.invoiceNo).toBe("TSL2026000000001");
    expect(second.invoiceNo).toBe("TSL2026000000002");
    expect(first.isSandbox).toBe(true);
    expect(first.status).toBe("TASLAK");
    expect(first.issuerVkn).toBe("1234567890");
    expect(updates[0]).toMatchObject({
      where: { id: "a", invoiceNo: null },
      data: { invoiceNo: "TSL2026000000001", invoiceIsSandbox: true },
    });
  });

  it("sends the draft to the REST integrator and stores its ETTN", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ uuid: "ettn-1" }), { status: 201 })
    ) as unknown as typeof fetch;
    const provider = createGenericRestEInvoiceProvider({
      name: "generic-rest",
      apiUrl: "https://api.example.test/",
      apiKey: "secret",
      fetchImpl,
    });
    const { tx } = fakeTx();
    const result = await issueInvoiceInTransaction(tx, {
      orderId: "a",
      orderNo: "OBP-1",
      invoiceType: "INDIVIDUAL",
      totalAmount: 600,
      seller,
      buyer,
      provider,
      now: new Date("2026-06-01T10:00:00Z"),
      env: envOf(),
    });
    expect(result).toMatchObject({
      invoiceNo: "OBP2026000000001",
      providerRef: "ettn-1",
      isSandbox: false,
      status: "GONDERILDI",
    });
    const [url, init] = (fetchImpl as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(url).toBe("https://api.example.test/invoices");
    expect((init as RequestInit).headers).toMatchObject({
      Authorization: "Bearer secret",
      "Idempotency-Key": "OBP2026000000001",
    });
  });

  it("surfaces integrator rejections as EInvoiceProviderError", async () => {
    const provider = createGenericRestEInvoiceProvider({
      name: "generic-rest",
      apiUrl: "https://api.example.test",
      apiKey: "secret",
      fetchImpl: (async () =>
        new Response(JSON.stringify({ message: "VKN hatalı" }), { status: 400 })) as unknown as typeof fetch,
    });
    const { tx } = fakeTx();
    await expect(
      issueInvoiceInTransaction(tx, {
        orderId: "a",
        orderNo: "OBP-1",
        invoiceType: "INDIVIDUAL",
        totalAmount: 600,
        seller,
        buyer,
        provider,
        env: envOf(),
      })
    ).rejects.toBeInstanceOf(EInvoiceProviderError);
  });

  it("refuses to double-invoice an order", async () => {
    const { tx } = fakeTx({ orderAlreadyInvoiced: true });
    const { provider } = resolveEInvoiceProvider(envOf());
    await expect(
      issueInvoiceInTransaction(tx, {
        orderId: "a",
        orderNo: "OBP-1",
        invoiceType: "INDIVIDUAL",
        totalAmount: 600,
        seller,
        buyer,
        provider,
        env: envOf(),
      })
    ).rejects.toBeInstanceOf(EInvoiceConflictError);
  });
});
