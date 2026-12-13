import crypto from "node:crypto";
import { toCents } from "@/lib/money";

/**
 * Ödeme sağlayıcı arayüzü. IYZICO_API_KEY ve IYZICO_SECRET_KEY tanımlıysa iyzico
 * Checkout Form, değilse (yalnızca development/test) para çekmeyen test (mock)
 * modu kullanılır. Production'da anahtar yoksa sağlayıcı açılmaz.
 * Kart bilgisi hiçbir modda bizim sunucumuza gelmez.
 */
export interface CheckoutInput {
  paymentId: string;
  inquiryCode: string;
  itemName: string;
  amount: number;
  buyer: {
    fullName: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    ip: string;
    /** 11 haneli TCKN (varsa). Yoksa IYZICO_DEFAULT_IDENTITY kullanılır. */
    identityNumber?: string;
  };
  callbackUrl: string;
}

export interface CheckoutSession {
  token: string;
  paymentUrl: string;
}

export type CheckoutResult =
  | { status: "SUCCESS"; paymentRef: string; providerTxnId?: string }
  | { status: "REVIEW" | "FAILURE"; reason: string };

export interface RefundInput {
  /** Bizim PaymentRefund kaydımızın id'si: iyzico conversationId olarak gider. */
  refundId: string;
  /** Payment.providerRef (ör. "IYZ-12345678"). */
  paymentRef: string;
  /** iyzico itemTransactions[0].paymentTransactionId (varsa klasik iade API'si). */
  providerTxnId?: string | null;
  amount: number;
  ip: string;
}

/**
 * UNKNOWN: istek gönderildi ama sonucu bilinmiyor (zaman aşımı/ağ hatası).
 * Bu durumda iade iyzico'da gerçekleşmiş olabilir; tekrar denenmemelidir.
 */
export type RefundResult =
  | { status: "SUCCESS"; refundRef: string }
  | { status: "FAILURE" | "UNKNOWN"; reason: string };

export interface PaymentProvider {
  name: "iyzico" | "mock";
  initialize(input: CheckoutInput): Promise<CheckoutSession>;
  /** expected: sonucu bizim başlattığımız ödemeyle eşleştirmek için. */
  retrieve(
    token: string,
    expected: { paymentId: string; amount: number },
    mockResult?: string
  ): Promise<CheckoutResult>;
  /** Kısmi veya tam iade. Mock sağlayıcı para hareketi yapmaz (yalnızca kayıt). */
  refund(input: RefundInput): Promise<RefundResult>;
}

const INIT_PATH = "/payment/iyzipos/checkoutform/initialize/auth/ecom";
const DETAIL_PATH = "/payment/iyzipos/checkoutform/auth/ecom/detail";
const REFUND_PATH = "/payment/refund";
const REFUND_V2_PATH = "/v2/payment/refund";

const hmac = (secretKey: string, data: string) =>
  crypto.createHmac("sha256", secretKey).update(data, "utf8").digest("hex");

export function iyziAuthorization(
  apiKey: string,
  secretKey: string,
  randomKey: string,
  path: string,
  body: string
) {
  const signature = hmac(secretKey, randomKey + path + body);
  const raw = `apiKey:${apiKey}&randomKey:${randomKey}&signature:${signature}`;
  return `IYZWSv2 ${Buffer.from(raw).toString("base64")}`;
}

/** Yanıt imzası: değerler ":" ile birleşir, tutarlarda sondaki sıfırlar atılır. */
export function iyziSignature(secretKey: string, values: (string | number)[]) {
  return hmac(secretKey, values.join(":"));
}

/** iyzico webhook (merchant notification) gövdesi. */
export interface IyzicoWebhookPayload {
  iyziEventType?: string;
  iyziEventTime?: number;
  iyziReferenceCode?: string;
  /** Checkout Form (HPP) bildirimlerinde */
  iyziPaymentId?: string | number;
  token?: string;
  /** API (non-HPP) bildirimlerinde */
  paymentId?: string | number;
  paymentConversationId?: string;
  status?: string;
  merchantId?: string | number;
}

const str = (v: unknown) => (v === undefined || v === null ? "" : String(v));

/**
 * X-IYZ-SIGNATURE-V3: HMAC-SHA256(secretKey, mesaj), hex.
 * Checkout Form: iyziEventType + iyziPaymentId + token + paymentConversationId + status
 * Direkt API:    iyziEventType + paymentId + paymentConversationId + status
 */
export function iyzicoWebhookSignatures(secretKey: string, p: IyzicoWebhookPayload) {
  // iyzico dokümanı mesajın başına secretKey eklenmesini söyler:
  // HMAC(key=secretKey, secretKey + iyziEventType + ...). Eski/alternatif
  // dokümanlarda önek yoktur; ikisi de secretKey bilmeden üretilemeyeceği için
  // her iki biçim de kabul edilir.
  const messages: string[] = [];
  if (p.token !== undefined || p.iyziPaymentId !== undefined) {
    messages.push(
      str(p.iyziEventType) +
        str(p.iyziPaymentId) +
        str(p.token) +
        str(p.paymentConversationId) +
        str(p.status)
    );
  }
  if (p.paymentId !== undefined) {
    messages.push(
      str(p.iyziEventType) + str(p.paymentId) + str(p.paymentConversationId) + str(p.status)
    );
  }
  return messages.flatMap((m) => [hmac(secretKey, secretKey + m), hmac(secretKey, m)]);
}

export function verifyIyzicoWebhookSignature(
  secretKey: string,
  payload: IyzicoWebhookPayload,
  signature: string | null | undefined
): boolean {
  const given = signature?.trim().toLowerCase();
  if (!secretKey || !given || !/^[0-9a-f]{64}$/.test(given)) return false;
  const givenBuf = Buffer.from(given, "hex");
  return iyzicoWebhookSignatures(secretKey, payload).some((c) =>
    crypto.timingSafeEqual(Buffer.from(c, "hex"), givenBuf)
  );
}

/** iyzico anahtarları tanımlıysa secretKey'i döner (webhook doğrulaması için). */
export function getIyzicoSecretKey(): string | null {
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  return apiKey && secretKey ? secretKey : null;
}

interface IyziResponse {
  status?: string;
  errorMessage?: string;
  token?: string;
  paymentPageUrl?: string;
  paymentStatus?: string;
  paymentId?: string;
  currency?: string;
  basketId?: string;
  conversationId?: string;
  paidPrice?: number;
  price?: number;
  fraudStatus?: number;
  signature?: string;
  itemTransactions?: { paymentTransactionId?: string | number }[];
  paymentTransactionId?: string | number;
}

function iyzicoProvider(apiKey: string, secretKey: string): PaymentProvider {
  const baseUrl =
    process.env.IYZICO_BASE_URL ||
    (process.env.NODE_ENV === "production"
      ? "https://api.iyzipay.com"
      : "https://sandbox-api.iyzipay.com");
  if (process.env.NODE_ENV === "production" && /sandbox/i.test(baseUrl)) {
    console.warn(
      "[IYZICO] Production'da sandbox adresi kullanılıyor; canlı için IYZICO_BASE_URL=https://api.iyzipay.com olmalı."
    );
  }

  async function call(path: string, payload: unknown): Promise<IyziResponse> {
    const body = JSON.stringify(payload);
    const randomKey = `${Date.now()}${crypto.randomBytes(6).toString("hex")}`;
    const res = await fetch(baseUrl + path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-iyzi-rnd": randomKey,
        Authorization: iyziAuthorization(apiKey, secretKey, randomKey, path, body),
      },
      body,
      signal: AbortSignal.timeout(15000),
    });
    return (await res.json()) as IyziResponse;
  }

  return {
    name: "iyzico",

    async initialize({ paymentId, inquiryCode, itemName, amount, buyer, callbackUrl }) {
      const [first, ...rest] = buyer.fullName.split(/\s+/);
      const address = {
        contactName: buyer.fullName,
        city: buyer.city,
        country: "Turkey",
        address: buyer.address,
      };
      const data = await call(INIT_PATH, {
        locale: "tr",
        conversationId: paymentId,
        price: amount,
        paidPrice: amount,
        currency: "TRY",
        basketId: paymentId,
        paymentGroup: "PRODUCT",
        callbackUrl,
        enabledInstallments: [1],
        buyer: {
          id: inquiryCode,
          name: first,
          surname: rest.join(" ") || first,
          // TC kimlik no toplamıyoruz; iyzico zorunlu alan için yer tutucu gönderilir.
          // Canlıya geçmeden iyzico ile teyit edilmeli; IYZICO_DEFAULT_IDENTITY ile ezilebilir.
          identityNumber:
            buyer.identityNumber && /^[1-9]\d{10}$/.test(buyer.identityNumber)
              ? buyer.identityNumber
              : process.env.IYZICO_DEFAULT_IDENTITY?.trim() || "11111111111",
          email: buyer.email,
          gsmNumber: buyer.phone,
          registrationAddress: buyer.address,
          city: buyer.city,
          country: "Turkey",
          ip: buyer.ip,
        },
        shippingAddress: address,
        billingAddress: address,
        basketItems: [
          {
            id: inquiryCode,
            name: itemName,
            category1: "Oto Elektronik",
            itemType: "PHYSICAL",
            price: amount,
          },
        ],
      });

      if (data.status !== "success" || !data.token || !data.paymentPageUrl) {
        throw new Error(data.errorMessage || "iyzico ödeme formu başlatılamadı.");
      }
      return { token: data.token, paymentUrl: data.paymentPageUrl };
    },

    async retrieve(token, expected) {
      const data = await call(DETAIL_PATH, {
        locale: "tr",
        conversationId: expected.paymentId,
        token,
      });

      if (data.status !== "success" || data.paymentStatus !== "SUCCESS") {
        return { status: "FAILURE", reason: data.errorMessage || "Ödeme onaylanmadı." };
      }

      const signature = iyziSignature(secretKey, [
        data.paymentStatus,
        data.paymentId ?? "",
        data.currency ?? "",
        data.basketId ?? "",
        data.conversationId ?? "",
        Number(data.paidPrice),
        Number(data.price),
        data.token ?? "",
      ]);
      if (
        signature !== data.signature ||
        data.basketId !== expected.paymentId ||
        Number(data.price) !== expected.amount ||
        data.currency !== "TRY"
      ) {
        console.error("iyzico verification mismatch", { paymentId: data.paymentId });
        return { status: "REVIEW", reason: "Ödeme doğrulanamadı." };
      }
      if (data.fraudStatus === 0) return { status: "REVIEW", reason: "Ödeme incelemede." };
      if (data.fraudStatus === -1) return { status: "FAILURE", reason: "Ödeme reddedildi." };

      const txnId = data.itemTransactions?.[0]?.paymentTransactionId;
      return {
        status: "SUCCESS",
        paymentRef: `IYZ-${data.paymentId}`,
        providerTxnId: txnId !== undefined && txnId !== null ? String(txnId) : undefined,
      };
    },

    async refund({ refundId, paymentRef, providerTxnId, amount, ip }) {
      const paymentId = paymentRef.replace(/^IYZ-/, "");
      // Tek sepet kalemi olduğu için kalem işlem id'si varsa klasik iade API'si,
      // yoksa ödeme id'si üzerinden v2 iade API'si kullanılır.
      const [path, payload] = providerTxnId
        ? [
            REFUND_PATH,
            {
              locale: "tr",
              conversationId: refundId,
              paymentTransactionId: providerTxnId,
              price: amount,
              currency: "TRY",
              ip,
            },
          ]
        : [
            REFUND_V2_PATH,
            {
              locale: "tr",
              conversationId: refundId,
              paymentId,
              price: amount,
              currency: "TRY",
              ip,
            },
          ];

      let data: IyziResponse;
      try {
        data = await call(path, payload);
      } catch (err) {
        console.error("iyzico refund request failed", { refundId, err });
        return {
          status: "UNKNOWN",
          reason: "iyzico iade isteğinin sonucu alınamadı. iyzico panelinden kontrol edin.",
        };
      }
      if (data.status !== "success") {
        return { status: "FAILURE", reason: data.errorMessage || "iyzico iadeyi reddetti." };
      }
      if (data.conversationId && data.conversationId !== refundId) {
        console.error("iyzico refund conversation mismatch", { refundId });
        return { status: "UNKNOWN", reason: "iyzico iade yanıtı doğrulanamadı." };
      }
      const ref = data.paymentTransactionId ?? data.paymentId ?? refundId;
      return { status: "SUCCESS", refundRef: `IYZ-RF-${ref}` };
    },
  };
}

/** Mock oturumu: retrieve'da expected ile eşleştirmek için saklanır. */
const mockSessions = new Map<string, { paymentId: string; amount: number }>();
const MOCK_SESSION_LIMIT = 500;

const mockProvider: PaymentProvider = {
  name: "mock",
  async initialize({ paymentId, amount }) {
    const token = `mock-${crypto.randomBytes(16).toString("hex")}`;
    if (mockSessions.size >= MOCK_SESSION_LIMIT) {
      const oldest = mockSessions.keys().next().value;
      if (oldest) mockSessions.delete(oldest);
    }
    mockSessions.set(token, { paymentId, amount });
    return { token, paymentUrl: `/odeme/test?token=${token}` };
  },
  async retrieve(token, expected, mockResult) {
    const session = mockSessions.get(token);
    const mismatched = session
      ? session.paymentId !== expected.paymentId ||
        toCents(session.amount) !== toCents(expected.amount)
      : !expected.paymentId.trim() ||
        !Number.isFinite(expected.amount) ||
        toCents(expected.amount) <= 0;
    if (mismatched) {
      return { status: "FAILURE", reason: "Test ödemesi doğrulanamadı." };
    }
    // mockResult yalnızca test mock'unda ve production dışında kabul edilir.
    const accepted =
      process.env.NODE_ENV !== "production" && mockResult === "success";
    return accepted
      ? { status: "SUCCESS", paymentRef: `MOCK-${token.slice(5, 17).toUpperCase()}` }
      : { status: "FAILURE", reason: "Test ödemesi reddedildi." };
  },
  async refund({ refundId }) {
    // Test modunda para hareketi yok: iade yalnızca muhasebe kaydı olarak işlenir.
    return { status: "SUCCESS", refundRef: `MOCK-RF-${refundId.slice(-10).toUpperCase()}` };
  },
};

export function getPaymentProvider(): PaymentProvider {
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  if (process.env.NODE_ENV === "production" && (!apiKey || !secretKey)) {
    throw new Error(
      "Ödeme sağlayıcısı yapılandırılmamış: IYZICO_API_KEY ve IYZICO_SECRET_KEY tanımlanmalıdır."
    );
  }
  return apiKey && secretKey ? iyzicoProvider(apiKey, secretKey) : mockProvider;
}

/**
 * Kayıtlı ödemenin sağlayıcısını döner (iade/mutabakat için). "mock" ödemeler
 * para hareketi içermediğinden her ortamda kayıt-only mock ile işlenir;
 * "iyzico" ödemeler için anahtarlar zorunludur.
 */
export function getPaymentProviderFor(name: string): PaymentProvider {
  if (name === "mock") return mockProvider;
  const apiKey = process.env.IYZICO_API_KEY?.trim();
  const secretKey = process.env.IYZICO_SECRET_KEY?.trim();
  if (name !== "iyzico" || !apiKey || !secretKey) {
    throw new Error(`Ödeme sağlayıcısı kullanılamıyor: ${name}`);
  }
  return iyzicoProvider(apiKey, secretKey);
}
