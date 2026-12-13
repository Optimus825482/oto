import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: {
    systemSetting: { findUnique: vi.fn() },
    notificationLog: { create: vi.fn(), findUnique: vi.fn(), update: vi.fn() },
  },
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import { retryNotification, sendNotification } from "@/lib/adapters/notifications";
import { encryptSecret } from "@/lib/crypto-secrets";

const sandboxRow = {
  smsProvider: "sandbox",
  netgsmUserCode: "",
  netgsmPassword: "",
  netgsmHeader: "",
  whatsappApiUrl: "",
  whatsappApiToken: "",
  cargoProvider: "sandbox",
  cargoApiKey: "",
  cargoApiSecret: "",
  vinApiUrl: "",
  vinApiKey: "",
};

describe("bildirim gönderimi ve sandbox işaretleme", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "notif-test-key");
    vi.stubEnv("SMS_PROVIDER", "");
    vi.spyOn(console, "warn").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    mockPrisma.notificationLog.create.mockImplementation(async ({ data }) => ({ id: "n1", ...data }));
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("SMS sağlayıcı yoksa SANDBOX ve açıklama ile loglanır", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue(sandboxRow);
    await sendNotification({ channel: "SMS", recipient: "05321234567", template: "T", message: "m" });
    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        status: "SANDBOX",
        errorMessage: expect.stringContaining("SANDBOX MOD"),
      }),
    });
  });

  it("WhatsApp HTTP hatası FAILED olarak loglanır (sessiz sandbox değil)", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      ...sandboxRow,
      whatsappApiUrl: "https://wa.example/send",
      whatsappApiToken: encryptSecret("tok"),
    });
    const fetchMock = vi.fn().mockResolvedValue(new Response("x", { status: 500 }));
    vi.stubGlobal("fetch", fetchMock);
    await sendNotification({ channel: "WHATSAPP", recipient: "905321234567", template: "T", message: "m" });
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer tok");
    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "FAILED", errorMessage: expect.stringContaining("500") }),
    });
  });

  it("panel bildirimi LOGGED", async () => {
    await sendNotification({ channel: "PANEL", recipient: "x", template: "T", message: "m" });
    expect(mockPrisma.notificationLog.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ status: "LOGGED" }),
    });
  });

  it("retryNotification: başarısız SMS'i yeniden gönderir ve sayacı artırır", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      ...sandboxRow,
      smsProvider: "netgsm",
      netgsmUserCode: "u",
      netgsmPassword: encryptSecret("p"),
      netgsmHeader: "H",
    });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(JSON.stringify({ code: "00" }), { status: 200 }))
    );
    mockPrisma.notificationLog.findUnique.mockResolvedValue({
      id: "n1", channel: "SMS", recipient: "05321234567", template: "T", message: "m", status: "FAILED",
    });
    mockPrisma.notificationLog.update.mockImplementation(async ({ data }) => ({ id: "n1", ...data }));
    const result = await retryNotification("n1");
    expect(result.ok).toBe(true);
    expect(mockPrisma.notificationLog.update).toHaveBeenCalledWith({
      where: { id: "n1" },
      data: expect.objectContaining({
        status: "SENT",
        errorMessage: null,
        retryCount: { increment: 1 },
        lastAttemptAt: expect.any(Date),
      }),
    });
  });

  it("retryNotification: SENT → 409, PANEL → 400, yok → 404", async () => {
    mockPrisma.notificationLog.findUnique.mockResolvedValueOnce({ id: "a", channel: "SMS", status: "SENT" });
    expect(await retryNotification("a")).toMatchObject({ ok: false, status: 409 });
    mockPrisma.notificationLog.findUnique.mockResolvedValueOnce({ id: "b", channel: "PANEL", status: "LOGGED" });
    expect(await retryNotification("b")).toMatchObject({ ok: false, status: 400 });
    mockPrisma.notificationLog.findUnique.mockResolvedValueOnce(null);
    expect(await retryNotification("c")).toMatchObject({ ok: false, status: 404 });
    expect(mockPrisma.notificationLog.update).not.toHaveBeenCalled();
  });
});
