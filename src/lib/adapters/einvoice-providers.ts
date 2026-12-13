import crypto from "node:crypto";
import {
  EInvoiceProviderError,
  type EInvoiceDraft,
  type EInvoiceProvider,
  type EInvoiceProviderResult,
} from "@/lib/adapters/einvoice";

/**
 * Gerçek e-fatura entegratörleri: Nilvera (doğrudan özel entegratör, REST) ve
 * Paraşüt (muhasebe + e-belge, JSON:API). EINVOICE_PROVIDER=nilvera|parasut.
 * Doküman: developer.nilvera.com, apidocs.parasut.com (devhub.parasut.com).
 * Canlıya geçmeden önce test hesabında bir fatura kesip alan adlarını doğrulayın.
 */

type FetchLike = typeof fetch;

function str(data: unknown, ...path: string[]): string | null {
  let cur: unknown = data;
  for (const key of path) {
    if (!cur || typeof cur !== "object") return null;
    cur = (cur as Record<string, unknown>)[key];
  }
  return typeof cur === "string" && cur.trim() ? cur.trim() : cur != null && typeof cur === "number" ? String(cur) : null;
}

async function readJson(res: Response): Promise<unknown> {
  return res.json().catch(() => null);
}

function errorDetail(data: unknown, status: number): string {
  const d = data as Record<string, unknown> | null;
  const list = (d?.Details ?? d?.errors) as unknown;
  if (Array.isArray(list) && list.length) {
    const first = list[0] as Record<string, unknown>;
    return String(first.description ?? first.detail ?? first.title ?? first.Description ?? `HTTP ${status}`);
  }
  return String(d?.Message ?? d?.message ?? d?.error ?? `HTTP ${status}`);
}

/** ETTN: fatura numarasından deterministik UUID → tekrar denemede 409 = zaten gönderildi. */
export function deterministicUuid(seed: string): string {
  const h = crypto.createHash("sha256").update(`otobeyin:${seed}`).digest("hex");
  const variant = ((parseInt(h[16], 16) & 0x3) | 0x8).toString(16);
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-${variant}${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

function netUnitPrice(draft: EInvoiceDraft) {
  return draft.lines.map((l, i) => ({
    index: String(i + 1),
    line: l,
  }));
}

// ---------------------------------------------------------------------------
// Nilvera
// ---------------------------------------------------------------------------

export interface NilveraOptions {
  apiKey: string;
  /** https://api.nilvera.com (canlı) veya https://apitest.nilvera.com (test) */
  baseUrl: string;
  sellerCity?: string;
  sellerDistrict?: string;
  siteUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
}

export function createNilveraProvider(opts: NilveraOptions): EInvoiceProvider {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = opts.baseUrl.replace(/\/+$/, "");
  const call = async (method: string, path: string, body?: unknown) => {
    let res: Response;
    try {
      res = await doFetch(`${base}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${opts.apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      });
    } catch (err) {
      throw new EInvoiceProviderError(
        `Nilvera'ya ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`
      );
    }
    return { res, data: await readJson(res) };
  };

  /** Alıcı VKN'si e-Fatura mükellefi mi? Canlı alias'ı döner. */
  async function lookupAlias(vkn: string): Promise<string | null> {
    const { res, data } = await call(
      "GET",
      `/general/GlobalCompany/GetGlobalCustomerInfo/${encodeURIComponent(vkn)}?globalUserType=Invoice`
    );
    if (res.status === 404) return null;
    if (!res.ok) throw new EInvoiceProviderError(`Nilvera mükellef sorgusu başarısız: ${errorDetail(data, res.status)}`, res.status);
    const aliases = ((data as { Aliases?: { Name?: string; DeletionTime?: string | null }[] })?.Aliases ?? []).filter(
      (a) => a.Name && !a.DeletionTime
    );
    return aliases[0]?.Name ?? null;
  }

  return {
    name: "nilvera",
    isSandbox: false,
    async issue(draft): Promise<EInvoiceProviderResult> {
      const uuid = deterministicUuid(
        draft.orderId ? `${draft.orderId}:${draft.invoiceNo}` : draft.invoiceNo
      );
      const alias =
        draft.profile === "EFATURA" && draft.buyer.taxNumber ? await lookupAlias(draft.buyer.taxNumber) : null;
      const isEfatura = Boolean(alias);

      const info: Record<string, unknown> = {
        UUID: uuid,
        InvoiceType: "SATIS",
        InvoiceSerieOrNumber: draft.invoiceNo,
        IssueDate: draft.issueDate.slice(0, 19),
        CurrencyCode: "TRY",
        LineExtensionAmount: draft.subtotal,
        KdvTotal: draft.kdvAmount,
        PayableAmount: draft.totalAmount,
        GeneralAllowanceTotal: 0,
      };
      if (isEfatura) {
        info.InvoiceProfile = "TICARIFATURA";
      } else {
        info.SalesPlatform = "INTERNET";
        info.SendType = "ELEKTRONIK";
        info.InternetInfo = {
          WebSite: opts.siteUrl || "https://otobeyinpazari.com",
          PaymentMethod: "KREDIKARTI/BANKAKARTI",
          PaymentAgentName: "iyzico",
          PaymentDate: draft.issueDate.slice(0, 10),
        };
      }
      const model = {
        [isEfatura ? "EInvoice" : "ArchiveInvoice"]: {
          InvoiceInfo: info,
          CompanyInfo: {
            TaxNumber: draft.seller.taxNumber,
            Name: draft.seller.legalTitle,
            TaxOffice: draft.seller.taxOffice,
            Address: draft.seller.address,
            District: opts.sellerDistrict || "-",
            City: opts.sellerCity || "-",
            Country: "Türkiye",
            Mail: draft.seller.email || undefined,
            PhoneNumber: draft.seller.phone || undefined,
          },
          CustomerInfo: {
            TaxNumber: draft.buyer.taxNumber || "11111111111",
            Name: draft.buyer.name,
            TaxOffice: draft.buyer.taxOffice || undefined,
            Address: draft.buyer.address || "-",
            District: "-",
            City: "-",
            Country: "Türkiye",
            Mail: draft.buyer.email || undefined,
            PhoneNumber: draft.buyer.phone || undefined,
          },
          InvoiceLines: netUnitPrice(draft).map(({ index, line }) => ({
            Index: index,
            Name: line.description,
            Quantity: line.quantity,
            UnitType: "C62",
            Price: line.unitPrice,
            AllowanceTotal: 0,
            KDVPercent: line.kdvRate,
            KDVTotal: line.kdvAmount,
          })),
          Notes: [`Sipariş ${draft.orderNo}`],
        },
        ...(isEfatura ? { CustomerAlias: alias } : {}),
      };

      const path = isEfatura ? "/einvoice/Send/Model" : "/earchive/Send/Model";
      const { res, data } = await call("POST", path, model);
      // 409: aynı UUID zaten gönderilmiş (önceki denemenin sonucu bilinmiyordu).
      if (res.status === 409) {
        return { providerRef: uuid, invoiceNo: draft.invoiceNo };
      }
      if (!res.ok) {
        throw new EInvoiceProviderError(`Nilvera faturayı reddetti: ${errorDetail(data, res.status)}`, res.status);
      }
      return {
        providerRef: str(data, "UUID") ?? uuid,
        invoiceNo: str(data, "InvoiceNumber"),
      };
    },
  };
}

// ---------------------------------------------------------------------------
// Paraşüt (API v4, JSON:API)
// ---------------------------------------------------------------------------

export interface ParasutOptions {
  clientId: string;
  clientSecret: string;
  username: string;
  password: string;
  companyId: string;
  baseUrl?: string;
  siteUrl?: string;
  fetchImpl?: FetchLike;
  timeoutMs?: number;
  /** Test için: trackable job beklemesi (ms). */
  pollMs?: number;
}

export function createParasutProvider(opts: ParasutOptions): EInvoiceProvider {
  const doFetch = opts.fetchImpl ?? fetch;
  const base = (opts.baseUrl || "https://api.parasut.com").replace(/\/+$/, "");
  const v4 = `${base}/v4/${encodeURIComponent(opts.companyId)}`;
  let token: { value: string; expires: number } | null = null;

  async function accessToken(): Promise<string> {
    if (token && token.expires > Date.now() + 30_000) return token.value;
    const res = await doFetch(`${base}/oauth/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        grant_type: "password",
        client_id: opts.clientId,
        client_secret: opts.clientSecret,
        username: opts.username,
        password: opts.password,
        redirect_uri: "urn:ietf:wg:oauth:2.0:oob",
      }),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
    }).catch((err) => {
      throw new EInvoiceProviderError(`Paraşüt'e ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`);
    });
    const data = await readJson(res);
    const value = str(data, "access_token");
    if (!res.ok || !value) {
      throw new EInvoiceProviderError("Paraşüt kimlik doğrulaması başarısız (client/kullanıcı bilgilerini kontrol edin).", res.status);
    }
    const ttl = Number((data as { expires_in?: number }).expires_in ?? 7200);
    token = { value, expires: Date.now() + ttl * 1000 };
    return value;
  }

  async function call(method: string, path: string, body?: unknown) {
    const t = await accessToken();
    let res: Response;
    try {
      res = await doFetch(`${v4}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${t}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(opts.timeoutMs ?? 20000),
      });
    } catch (err) {
      throw new EInvoiceProviderError(`Paraşüt'e ulaşılamadı: ${err instanceof Error ? err.message : String(err)}`);
    }
    const data = await readJson(res);
    if (!res.ok) {
      throw new EInvoiceProviderError(`Paraşüt isteği reddedildi (${path}): ${errorDetail(data, res.status)}`, res.status);
    }
    return data;
  }

  async function waitJob(id: string) {
    for (let i = 0; i < 20; i++) {
      const job = await call("GET", `/trackable_jobs/${id}`);
      const status = str(job, "data", "attributes", "status");
      if (status === "done") return;
      if (status === "error") {
        const errs = (job as { data?: { attributes?: { errors?: unknown[] } } }).data?.attributes?.errors;
        throw new EInvoiceProviderError(`Paraşüt e-belge işi hata verdi: ${JSON.stringify(errs ?? []).slice(0, 300)}`);
      }
      await new Promise((r) => setTimeout(r, opts.pollMs ?? 1500));
    }
    throw new EInvoiceProviderError("Paraşüt e-belge işi zaman aşımına uğradı; Paraşüt panelinden kontrol edin.");
  }

  return {
    name: "parasut",
    isSandbox: false,
    async issue(draft) {
      const issueDay = draft.issueDate.slice(0, 10);
      // Mükellef sorgusu: e-Fatura kullanıcısıysa e-Fatura, değilse e-Arşiv.
      let inbox: string | null = null;
      if (draft.profile === "EFATURA" && draft.buyer.taxNumber) {
        const r = await call("GET", `/e_invoice_inboxes?filter[vkn]=${encodeURIComponent(draft.buyer.taxNumber)}`);
        inbox = str((r as { data?: { attributes?: unknown }[] }).data?.[0], "attributes", "e_invoice_address");
      }

      const contact = await call("POST", "/contacts", {
        data: {
          type: "contacts",
          attributes: {
            name: draft.buyer.name,
            contact_type: draft.buyer.isCorporate ? "company" : "person",
            account_type: "customer",
            tax_number: draft.buyer.taxNumber ?? undefined,
            tax_office: draft.buyer.taxOffice ?? undefined,
            email: draft.buyer.email ?? undefined,
            phone: draft.buyer.phone ?? undefined,
            address: draft.buyer.address ?? undefined,
          },
        },
      });
      const contactId = str(contact, "data", "id");
      if (!contactId) throw new EInvoiceProviderError("Paraşüt müşteri kaydı oluşturulamadı.");

      const invoice = await call("POST", "/sales_invoices", {
        data: {
          type: "sales_invoices",
          attributes: {
            item_type: "invoice",
            issue_date: issueDay,
            currency: "TRL",
            description: `Sipariş ${draft.orderNo}`,
            order_no: draft.orderNo,
            order_date: issueDay,
            billing_address: draft.buyer.address ?? undefined,
            tax_number: draft.buyer.taxNumber ?? undefined,
            tax_office: draft.buyer.taxOffice ?? undefined,
          },
          relationships: {
            contact: { data: { type: "contacts", id: contactId } },
            details: {
              data: draft.lines.map((l) => ({
                type: "sales_invoice_details",
                attributes: {
                  quantity: l.quantity,
                  unit_price: l.unitPrice,
                  vat_rate: l.kdvRate,
                  description: l.description,
                },
              })),
            },
          },
        },
      });
      const invoiceId = str(invoice, "data", "id");
      if (!invoiceId) throw new EInvoiceProviderError("Paraşüt satış faturası oluşturulamadı.");

      const doc = inbox
        ? await call("POST", "/e_invoices", {
            data: {
              type: "e_invoices",
              attributes: { scenario: "commercial", to: inbox },
              relationships: { invoice: { data: { type: "sales_invoices", id: invoiceId } } },
            },
          })
        : await call("POST", "/e_archives", {
            data: {
              type: "e_archives",
              attributes: {
                internet_sale: {
                  url: opts.siteUrl || "https://otobeyinpazari.com",
                  payment_type: "KREDIKARTI/BANKAKARTI",
                  payment_platform: "iyzico",
                  payment_date: issueDay,
                },
              },
              relationships: { sales_invoice: { data: { type: "sales_invoices", id: invoiceId } } },
            },
          });
      const jobId = str(doc, "data", "id");
      if (jobId) await waitJob(jobId);

      const withDoc = await call("GET", `/sales_invoices/${invoiceId}?include=active_e_document`);
      const docId = str(withDoc, "data", "relationships", "active_e_document", "data", "id");
      let invoiceNo: string | null = null;
      if (docId) {
        const d = await call("GET", `/${inbox ? "e_invoices" : "e_archives"}/${docId}`);
        invoiceNo = str(d, "data", "attributes", "invoice_number");
      }
      // providerRef: iade/iptal için Paraşüt satış faturası id'si.
      return { providerRef: `sales_invoices:${invoiceId}`, invoiceNo };
    },
  };
}
