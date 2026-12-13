import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockSettings, mockLimit } = vi.hoisted(() => ({
  mockSettings: vi.fn(),
  mockLimit: vi.fn(),
}));
vi.mock("@/lib/settings", () => ({ getIntegrationSettings: mockSettings }));
vi.mock("@/lib/rate-limit", () => ({
  isRateLimited: mockLimit,
  registerRateLimitHit: vi.fn(),
}));

import { clearOemCache, resolveActiveProvider, searchExternalParts } from "@/lib/adapters/oem-search";

const ready = { oemProvider: "sase", oemApiUrl: "https://x.test", oemApiKey: "k" };

describe("oem-search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    clearOemCache();
    mockLimit.mockResolvedValue(false);
  });

  it("yerel sağlayıcıda veya eksik anahtarda null döner", async () => {
    expect(resolveActiveProvider({ ...ready, oemProvider: "local" })).toBeNull();
    expect(resolveActiveProvider({ ...ready, oemApiKey: "" })).toBeNull();
    expect(resolveActiveProvider(ready)?.provider.id).toBe("sase");
  });

  it("sağlayıcı hata verirse null döner (yerel fallback)", async () => {
    mockSettings.mockResolvedValue(ready);
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await searchExternalParts("0281012345")).toBeNull();
    spy.mockRestore();
  });

  it("rate limit dolunca sağlayıcı çağrılmaz", async () => {
    mockSettings.mockResolvedValue(ready);
    mockLimit.mockResolvedValue(true);
    expect(await searchExternalParts("0281012345")).toBeNull();
  });

  it("kısa sorguda null döner", async () => {
    expect(await searchExternalParts("ab")).toBeNull();
  });
});
