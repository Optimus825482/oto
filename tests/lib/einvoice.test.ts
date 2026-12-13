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
  einvoiceEnv,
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

import { createNilveraProvider, createParasutProvider, deterministicUuid } from "@/lib/adapters/einvoice-providers";

const baseDraft = {
  invoiceNo: "OBP2026000000001",
  invoiceType: "INDIVIDUAL",
  profile: "EARSIV",
  issueDate: "2026-12-13T10:00:00.000Z",
  orderNo: "S-1",
  currency: "TRY",
  seller: { legalTitle: "Test Ltd", taxOffice: "Kadıköy", taxNumber: "1234567890", address: "Adres 1 İstanbul", phone: "", email: "" },
  buyer: { name: "Ali Veli", isCorporate: false, taxNumber: null, taxOffice: null, address: "Adres", phone: null, email: null },
  lines: [{ description: "Ürün", quantity: 1, unitPrice: 100, kdvRate: 20, kdvAmount: 20, lineTotal: 120 }],
  kdvRate: 20, subtotal: 100, kdvAmount: 20, totalAmount: 120,
} as never;

describe("nilvera / parasut adapters", () => {
  it("deterministic UUID is stable and valid", () => {
    expect(deterministicUuid("a")).toBe(deterministicUuid("a"));
    expect(deterministicUuid("a")).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });
  it("nilvera sends e-Arşiv and treats 409 as already sent", async () => {
    const calls: string[] = [];
    const f = (async (url: string) => {
      calls.push(url);
      return new Response(JSON.stringify({ UUID: "u", InvoiceNumber: "OBP2026000000001" }), { status: 200 });
    }) as unknown as typeof fetch;
    const p = createNilveraProvider({ apiKey: "k", baseUrl: "https://apitest.nilvera.com", fetchImpl: f });
    const r = await p.issue(baseDraft);
    expect(calls[0]).toBe("https://apitest.nilvera.com/earchive/Send/Model");
    expect(r.providerRef).toBe("u");
    const f409 = (async () => new Response("{}", { status: 409 })) as unknown as typeof fetch;
    const r2 = await createNilveraProvider({ apiKey: "k", baseUrl: "https://x", fetchImpl: f409 }).issue(baseDraft);
    expect(r2.providerRef).toBe(deterministicUuid("OBP2026000000001"));
  });
  it("parasut runs contact→invoice→e_archive→job", async () => {
    const seen: string[] = [];
    const f = (async (url: string, init?: RequestInit) => {
      seen.push(`${init?.method ?? "GET"} ${url.replace("https://api.parasut.com", "")}`);
      if (url.endsWith("/oauth/token")) return new Response(JSON.stringify({ access_token: "t", expires_in: 7200 }));
      if (url.endsWith("/contacts")) return new Response(JSON.stringify({ data: { id: "1" } }), { status: 201 });
      if (url.endsWith("/sales_invoices")) return new Response(JSON.stringify({ data: { id: "2" } }), { status: 201 });
      if (url.endsWith("/e_archives")) return new Response(JSON.stringify({ data: { id: "job1" } }), { status: 201 });
      if (url.includes("/trackable_jobs/")) return new Response(JSON.stringify({ data: { attributes: { status: "done" } } }));
      if (url.includes("include=active_e_document")) return new Response(JSON.stringify({ data: { relationships: { active_e_document: { data: { id: "9" } } } } }));
      return new Response(JSON.stringify({ data: { attributes: { invoice_number: "GIB2026000000007" } } }));
    }) as unknown as typeof fetch;
    const p = createParasutProvider({ clientId: "a", clientSecret: "b", username: "c", password: "d", companyId: "5", fetchImpl: f, pollMs: 1 });
    const r = await p.issue(baseDraft);
    expect(r.invoiceNo).toBe("GIB2026000000007");
    expect(r.providerRef).toBe("sales_invoices:2");
    expect(seen.some((s) => s.startsWith("POST /v4/5/e_archives"))).toBe(true);
  });
});

describe("einvoiceEnv: admin ayarları", () => {
  const settings = {
    einvoiceProvider: "nilvera",
    einvoiceApiUrl: "",
    einvoiceApiKey: "db-key",
    einvoiceSeries: "abc",
    einvoiceSellerCity: "",
    einvoiceSellerDistrict: "",
    parasutClientId: "",
    parasutClientSecret: "",
    parasutUsername: "",
    parasutPassword: "",
    parasutCompanyId: "",
  };

  it("ayarlar env'in önüne geçer: sağlayıcı ve seri", () => {
    const env = einvoiceEnv(settings, envOf({ EINVOICE_PROVIDER: "sandbox", EINVOICE_SERIES: "ZZZ" }));
    const resolved = resolveEInvoiceProvider(env);
    expect(resolved.provider.name).toBe("nilvera");
    expect(resolved.warning).toBeNull();
    expect(invoiceSeriesFor(false, env)).toBe("ABC");
  });

  it("eksik Paraşüt bilgisi taslağa düşer ve ayar ekranını gösterir", () => {
    const resolved = resolveEInvoiceProvider(einvoiceEnv({ ...settings, einvoiceProvider: "parasut" }, envOf()));
    expect(resolved.provider.isSandbox).toBe(true);
    expect(resolved.warning).toMatch(/Entegrasyonlar/);
  });
});
