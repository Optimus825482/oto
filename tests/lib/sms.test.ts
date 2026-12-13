import { describe, it, expect } from "vitest";
import { normalizeTrPhone } from "@/lib/adapters/sms";

describe("normalizeTrPhone", () => {
  it("reduces Turkish mobile formats to 10 digits", () => {
    for (const raw of ["0532 123 45 67", "+90 532 123 45 67", "00905321234567", "5321234567"]) {
      expect(normalizeTrPhone(raw)).toBe("5321234567");
    }
  });
});

import { netgsmSend } from "@/lib/adapters/sms";

describe("netgsmSend", () => {
  const creds = { userCode: "u", password: "p", header: "H" };
  const mk = (status: number, body: unknown) =>
    (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;
  it("returns jobId on code 00", async () => {
    const r = await netgsmSend(creds, "0532 123 45 67", "x", { fetchImpl: mk(200, { code: "00", jobid: "123" }) });
    expect(r).toEqual({ status: "SENT", jobId: "123" });
  });
  it("treats code 00 without jobid as sent, so a retry cannot send a second SMS", async () => {
    const r = await netgsmSend(creds, "5321234567", "x", { fetchImpl: mk(200, { code: "00" }) });
    expect(r).toEqual({ status: "SENT" });
  });
  it("maps error codes and retryability, even on HTTP 406", async () => {
    const r = await netgsmSend(creds, "5321234567", "x", { fetchImpl: mk(406, { code: "40" }) });
    expect(r.status).toBe("FAILED");
    expect(r.error).toContain("başlığı");
    expect(r.retryable).toBe(false);
    const r2 = await netgsmSend(creds, "5321234567", "x", { fetchImpl: mk(200, { code: "80" }) });
    expect(r2.retryable).toBe(true);
  });
  it("uses otp endpoint and rejects bad numbers", async () => {
    let url = "";
    const f = (async (u: string) => { url = u; return new Response(JSON.stringify({ code: "00", jobid: "1" })); }) as unknown as typeof fetch;
    await netgsmSend(creds, "5321234567", "x", { otp: true, fetchImpl: f });
    expect(url).toContain("/sms/rest/v2/otp");
    expect((await netgsmSend(creds, "123", "x")).status).toBe("FAILED");
  });
});
