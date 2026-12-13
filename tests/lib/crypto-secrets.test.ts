import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  ENCRYPTED_PREFIX,
  isUnchangedSecretInput,
  maskSecret,
  SECRET_MASK,
} from "@/lib/crypto-secrets";

describe("crypto-secrets (AES-256-GCM)", () => {
  beforeEach(() => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "test-key-for-unit-tests");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("şifreler ve çözer; her seferinde farklı IV kullanır", () => {
    const a = encryptSecret("netgsm-sifre-123");
    const b = encryptSecret("netgsm-sifre-123");
    expect(a.startsWith(ENCRYPTED_PREFIX)).toBe(true);
    expect(a).not.toBe(b);
    expect(a).not.toContain("netgsm-sifre-123");
    expect(decryptSecret(a)).toBe("netgsm-sifre-123");
    expect(decryptSecret(b)).toBe("netgsm-sifre-123");
  });

  it("eski düz metin değerleri olduğu gibi okur (geriye uyumluluk)", () => {
    expect(decryptSecret("legacy-plain-token")).toBe("legacy-plain-token");
    expect(decryptSecret("")).toBe("");
    expect(decryptSecret(null)).toBe("");
  });

  it("çift şifreleme yapmaz, boş değeri boş bırakır", () => {
    const enc = encryptSecret("x");
    expect(encryptSecret(enc)).toBe(enc);
    expect(encryptSecret("")).toBe("");
  });

  it("yanlış anahtarla veya bozuk veride boş döner", () => {
    const enc = encryptSecret("gizli");
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "baska-anahtar");
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(decryptSecret(enc)).toBe("");
    expect(decryptSecret(`${ENCRYPTED_PREFIX}bozuk`)).toBe("");
    spy.mockRestore();
  });

  it("64 karakter hex anahtarı doğrudan kabul eder", () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "a".repeat(64));
    expect(decryptSecret(encryptSecret("hex-key"))).toBe("hex-key");
  });

  it("production'da anahtar yoksa hata fırlatır", () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "");
    vi.stubEnv("NODE_ENV", "production");
    expect(() => encryptSecret("x")).toThrow(/SETTINGS_ENCRYPTION_KEY/);
  });

  it("geliştirmede anahtar yoksa uyarı verip çalışır", () => {
    vi.stubEnv("SETTINGS_ENCRYPTION_KEY", "");
    vi.stubEnv("NODE_ENV", "development");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    expect(decryptSecret(encryptSecret("dev"))).toBe("dev");
    warn.mockRestore();
  });

  it("maske ve 'değişiklik yok' girdisi", () => {
    expect(maskSecret("abc")).toBe(SECRET_MASK);
    expect(maskSecret("")).toBe("");
    expect(isUnchangedSecretInput("")).toBe(true);
    expect(isUnchangedSecretInput(undefined)).toBe(true);
    expect(isUnchangedSecretInput(SECRET_MASK)).toBe(true);
    expect(isUnchangedSecretInput("••••")).toBe(true);
    expect(isUnchangedSecretInput("yeni-deger")).toBe(false);
  });
});
