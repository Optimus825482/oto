import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { systemSetting: { findUnique: vi.fn(), upsert: vi.fn() } },
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));
vi.mock("@/lib/auth", () => ({ requireRole: vi.fn(async () => ({ user: { id: "u1", role: "ADMIN" } })) }));
vi.mock("@/lib/audit", () => ({ recordAudit: vi.fn() }));

import { PATCH } from "@/app/api/admin/integrations/route";

const patch = (body: unknown) =>
  PATCH(new Request("http://localhost/api/admin/integrations", { method: "PATCH", body: JSON.stringify(body) }));

describe("PATCH /api/admin/integrations: e-fatura doğrulaması", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPrisma.systemSetting.findUnique.mockResolvedValue(null);
    mockPrisma.systemSetting.upsert.mockResolvedValue({});
  });

  it.each([
    { einvoiceSeries: "AB" },
    { einvoiceSeries: "tsl" },
    { einvoiceApiUrl: "http://api.example.com" },
  ])("reddeder: %o", async (body) => {
    expect((await patch(body)).status).toBe(400);
    expect(mockPrisma.systemSetting.upsert).not.toHaveBeenCalled();
  });

  it("geçerli değerleri yazar, seriyi büyük harfe çevirir", async () => {
    const res = await patch({ einvoiceProvider: "nilvera", einvoiceSeries: "obp", einvoiceApiUrl: "https://apitest.nilvera.com" });
    expect(res.status).toBe(200);
    expect(mockPrisma.systemSetting.upsert.mock.calls[0][0].update).toMatchObject({
      einvoiceProvider: "nilvera",
      einvoiceSeries: "OBP",
    });
  });
});
