import { describe, expect, it } from "vitest";
import crypto from "node:crypto";
import {
  getPaymentProvider,
  iyziAuthorization,
  iyziSignature,
  verifyIyzicoWebhookSignature,
} from "@/lib/adapters/payment";

describe("iyzico adapter", () => {
  it("builds the IYZWSv2 header over randomKey + path + body", () => {
    const header = iyziAuthorization("key", "secret", "rnd", "/p", "{}");
    const raw = Buffer.from(header.replace("IYZWSv2 ", ""), "base64").toString();
    expect(raw).toMatch(/^apiKey:key&randomKey:rnd&signature:[0-9a-f]{64}$/);
  });

  it("matches the signature example from the iyzico docs", () => {
    const signature = iyziSignature("sandbox-qaIiLIxhjMgx3LSKIVvp6j17NunHOFtD", [
      22416032, "TRY", "basketId", "conversationId", 10.5, 10.5,
    ]);
    expect(signature).toBe("836c3a6c8db86c81043f2ca74edb13518b54a813f454f8dd762f0dd658610173");
  });

  it("falls back to mock mode without keys", async () => {
    delete process.env.IYZICO_API_KEY;
    const provider = getPaymentProvider();
    expect(provider.name).toBe("mock");
    const expected = { paymentId: "PAY-1", amount: 100 };
    expect((await provider.retrieve("mock-abc", expected, "success")).status).toBe("SUCCESS");
    expect((await provider.retrieve("mock-abc", expected)).status).toBe("FAILURE");
  });
});

describe("iyzico webhook signature (X-IYZ-SIGNATURE-V3)", () => {
  const secret = "secret";
  const h = (msg: string) =>
    crypto.createHmac("sha256", secret).update(msg).digest("hex");

  it("accepts the checkout-form (HPP) format", () => {
    const payload = {
      iyziEventType: "CHECKOUT_FORM_AUTH",
      iyziPaymentId: 123,
      token: "tok",
      paymentConversationId: "PAY-1",
      status: "SUCCESS",
    };
    const sig = h("CHECKOUT_FORM_AUTH123tokPAY-1SUCCESS");
    expect(verifyIyzicoWebhookSignature(secret, payload, sig)).toBe(true);
    expect(verifyIyzicoWebhookSignature(secret, payload, sig.toUpperCase())).toBe(true);
    expect(verifyIyzicoWebhookSignature(secret, { ...payload, status: "FAILURE" }, sig)).toBe(false);
    expect(verifyIyzicoWebhookSignature("other", payload, sig)).toBe(false);
  });

  it("accepts the direct API format", () => {
    const payload = {
      iyziEventType: "API_AUTH",
      paymentId: "123",
      paymentConversationId: "PAY-1",
      status: "SUCCESS",
    };
    expect(verifyIyzicoWebhookSignature(secret, payload, h("API_AUTH123PAY-1SUCCESS"))).toBe(true);
  });

  it("rejects missing or malformed signatures", () => {
    expect(verifyIyzicoWebhookSignature(secret, { token: "t" }, null)).toBe(false);
    expect(verifyIyzicoWebhookSignature(secret, { token: "t" }, "xyz")).toBe(false);
  });
});

describe("mock refund", () => {
  it("records without network", async () => {
    delete process.env.IYZICO_API_KEY;
    const result = await getPaymentProvider().refund({
      refundId: "rf-abc",
      paymentRef: "MOCK-1",
      amount: 10,
      ip: "127.0.0.1",
    });
    expect(result.status).toBe("SUCCESS");
  });
});

describe("mock sağlayıcı production'da", () => {
  it("production'da anahtar yoksa mock açılmaz", () => {
    const env = process.env as Record<string, string | undefined>;
    const saved = { n: env.NODE_ENV, k: env.IYZICO_API_KEY, s: env.IYZICO_SECRET_KEY };
    env.NODE_ENV = "production";
    delete env.IYZICO_API_KEY;
    delete env.IYZICO_SECRET_KEY;
    try {
      expect(() => getPaymentProvider()).toThrow(/yapılandırılmamış/);
    } finally {
      env.NODE_ENV = saved.n;
      if (saved.k !== undefined) env.IYZICO_API_KEY = saved.k;
      if (saved.s !== undefined) env.IYZICO_SECRET_KEY = saved.s;
    }
  });

  it("production'da mock retrieve success sonucunu kabul etmez", async () => {
    const env = process.env as Record<string, string | undefined>;
    const savedN = env.NODE_ENV;
    const savedK = env.IYZICO_API_KEY;
    delete env.IYZICO_API_KEY;
    const provider = getPaymentProvider(); // test ortamında mock
    env.NODE_ENV = "production";
    try {
      const r = await provider.retrieve("mock-abc", { paymentId: "P", amount: 100 }, "success");
      expect(r.status).toBe("FAILURE");
    } finally {
      env.NODE_ENV = savedN;
      if (savedK !== undefined) env.IYZICO_API_KEY = savedK;
    }
  });
});
