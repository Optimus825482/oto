import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { mockPrisma } = vi.hoisted(() => ({
  mockPrisma: { systemSetting: { findUnique: vi.fn(), upsert: vi.fn() } },
}));
vi.mock("@/lib/db", () => ({ prisma: mockPrisma }));

import { decryptSecret, encryptSecret, isEncryptedSecret, SECRET_MASK } from "@/lib/crypto-secrets";
import {
  buildAdminIntegrationView,
  buildIntegrationUpdate,
  getIntegrationSettings,
  getIntegrationSettingsForAdmin,
  getNotificationSandboxStatus,
  saveIntegrationSettings,
  type IntegrationSettingsDTO,
} from "@/lib/settings";

const base: IntegrationSettingsDTO = {
  smsProvider: "netgsm",
  netgsmUserCode: "user",
  netgsmPassword: "pw",
  netgsmHeader: "HDR",
  whatsappApiUrl: "",
  whatsappApiToken: "",
  cargoProvider: "sandbox",
  cargoApiKey: "",
  cargoApiSecret: "",
  vinApiUrl: "",
  vinApiKey: "",
  einvoiceProvider: "sandbox",
  einvoiceApiUrl: "",
  einvoiceApiKey: "",
  einvoiceSeries: "",
  einvoiceSellerCity: "",
  einvoiceSellerDistrict: "",
  parasutClientId: "",
  parasutClientSecret: "",
  parasutUsername: "",
  parasutPassword: "",
  parasutCompanyId: "",
  oemProvider: "local",
  oemApiUrl: "",
  oemApiKey: "",
};

describe("entegrasyon sırlarının şifrelenmesi", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "settings-test-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("getIntegrationSettings şifreli ve eski düz metin değerleri çözer", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      ...base,
      netgsmPassword: encryptSecret("gercek-sifre"),
      whatsappApiToken: "legacy-plain",
      whatsappApiUrl: "https://wa.example/send",
    });
    const s = await getIntegrationSettings();
    expect(s.netgsmPassword).toBe("gercek-sifre");
    expect(s.whatsappApiToken).toBe("legacy-plain");
  });

  it("admin görünümü sırları maskeler ve sandbox durumunu verir", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      ...base,
      netgsmPassword: encryptSecret("gercek-sifre"),
    });
    const view = await getIntegrationSettingsForAdmin();
    expect(view.integrations.netgsmPassword).toBe(SECRET_MASK);
    expect(JSON.stringify(view)).not.toContain("gercek-sifre");
    expect(view.secretsConfigured.netgsmPassword).toBe(true);
    expect(view.secretsConfigured.cargoApiKey).toBe(false);
    expect(view.sandbox).toEqual({ sms: false, whatsapp: true });
  });

  it("sandbox durumu: netgsm eksikse SMS sandbox", () => {
    expect(getNotificationSandboxStatus({ ...base, smsProvider: "sandbox" }).sms).toBe(true);
    expect(getNotificationSandboxStatus({ ...base, netgsmPassword: "" }).sms).toBe(true);
    expect(buildAdminIntegrationView(base).sandbox.sms).toBe(false);
  });

  it("boş veya maskeli sır gönderilirse mevcut değer korunur", () => {
    const existing = { ...base, netgsmPassword: encryptSecret("eski"), cargoApiKey: encryptSecret("k") };
    const { data, changedFields } = buildIntegrationUpdate(
      { netgsmPassword: "", cargoApiKey: SECRET_MASK, netgsmHeader: "YENI" },
      existing
    );
    expect(data.netgsmPassword).toBeUndefined();
    expect(data.cargoApiKey).toBeUndefined();
    expect(data.netgsmHeader).toBe("YENI");
    expect(changedFields).toEqual(["netgsmHeader"]);
  });

  it("yeni sır şifrelenerek yazılır, eski düz metinler de şifrelenir", () => {
    const existing = { ...base, netgsmPassword: "eski-duz", vinApiKey: "vin-duz" };
    const { data, changedFields } = buildIntegrationUpdate({ netgsmPassword: "yeni" }, existing);
    expect(isEncryptedSecret(data.netgsmPassword)).toBe(true);
    expect(decryptSecret(data.netgsmPassword)).toBe("yeni");
    expect(isEncryptedSecret(data.vinApiKey)).toBe(true);
    expect(decryptSecret(data.vinApiKey)).toBe("vin-duz");
    expect(changedFields).toEqual(["netgsmPassword"]);
  });

  it("aynı sır tekrar girilirse değişiklik sayılmaz; clearSecrets boşaltır", () => {
    const existing = { ...base, netgsmPassword: encryptSecret("ayni"), cargoApiKey: encryptSecret("x") };
    const r1 = buildIntegrationUpdate({ netgsmPassword: "ayni" }, existing);
    expect(r1.changedFields).toEqual([]);
    const r2 = buildIntegrationUpdate({}, existing, ["cargoApiKey"]);
    expect(r2.data.cargoApiKey).toBe("");
    expect(r2.changedFields).toEqual(["cargoApiKey"]);
  });

  it("saveIntegrationSettings DB'ye şifreli yazar, denetim özetinde sır göstermez", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({ ...base, whatsappApiToken: "" });
    mockPrisma.systemSetting.upsert.mockResolvedValue({});
    const result = await saveIntegrationSettings({ whatsappApiToken: "tok-123" });
    const call = mockPrisma.systemSetting.upsert.mock.calls[0][0];
    expect(isEncryptedSecret(call.update.whatsappApiToken)).toBe(true);
    expect(call.update.netgsmPassword).toMatch(/^enc:v1:/); // eski düz "pw" yükseltildi
    expect(JSON.stringify(result)).not.toContain("tok-123");
    expect(result.changedFields).toEqual(["whatsappApiToken"]);
  });
});

describe("e-fatura entegrasyon ayarları", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "settings-test-key");
    vi.stubEnv("EINVOICE_PROVIDER", "nilvera");
    vi.stubEnv("EINVOICE_API_KEY", "env-key");
  });
  afterEach(() => vi.unstubAllEnvs());

  it("DB boşsa .env, doluysa DB kazanır", async () => {
    mockPrisma.systemSetting.findUnique.mockResolvedValue({ einvoiceProvider: "", einvoiceApiKey: "" });
    expect(await getIntegrationSettings()).toMatchObject({ einvoiceProvider: "nilvera", einvoiceApiKey: "env-key" });
    mockPrisma.systemSetting.findUnique.mockResolvedValue({
      einvoiceProvider: "parasut",
      einvoiceApiKey: encryptSecret("db-key"),
    });
    expect(await getIntegrationSettings()).toMatchObject({ einvoiceProvider: "parasut", einvoiceApiKey: "db-key" });
  });

  it("e-fatura sırları maskelenir ve şifreli yazılır", async () => {
    const secrets = { einvoiceApiKey: "s-api", parasutClientSecret: "s-client", parasutPassword: "s-pass" };
    const view = buildAdminIntegrationView({ ...base, ...secrets });
    expect(JSON.stringify(view)).not.toMatch(/s-api|s-client|s-pass/);
    const { data } = buildIntegrationUpdate(secrets, null);
    for (const [key, value] of Object.entries(secrets)) {
      const stored = data[key as keyof typeof secrets];
      expect(isEncryptedSecret(stored)).toBe(true);
      expect(decryptSecret(stored!)).toBe(value);
    }
  });
});
