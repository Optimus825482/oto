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
  };
  callbackUrl: string;
}

export interface CheckoutSession {
  token: string;
  paymentUrl: string;
}

export type CheckoutResult =
  | { status: "SUCCESS"; paymentRef: string }
  | { status: "REVIEW" | "FAILURE"; reason: string };

export interface PaymentProvider {
  name: "iyzico" | "mock";
  initialize(input: CheckoutInput): Promise<CheckoutSession>;
  /** expected: sonucu bizim başlattığımız ödemeyle eşleştirmek için. */
  retrieve(
    token: string,
    expected: { paymentId: string; amount: number },
    mockResult?: string
  ): Promise<CheckoutResult>;
}

const INIT_PATH = "/payment/iyzipos/checkoutform/initialize/auth/ecom";
const DETAIL_PATH = "/payment/iyzipos/checkoutform/auth/ecom/detail";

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
}

function iyzicoProvider(apiKey: string, secretKey: string): PaymentProvider {
  const baseUrl = process.env.IYZICO_BASE_URL || "https://sandbox-api.iyzipay.com";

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
          // TC kimlik no toplamıyoruz; canlıya geçmeden iyzico ile teyit edilmeli.
          identityNumber: "11111111111",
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

      return { status: "SUCCESS", paymentRef: `IYZ-${data.paymentId}` };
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
