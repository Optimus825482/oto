import { describe, expect, it } from "vitest";
import { getPaymentProvider, iyziAuthorization, iyziSignature } from "@/lib/adapters/payment";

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
