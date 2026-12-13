import crypto from "node:crypto";

/**
 * DB'de saklanan entegrasyon sırları (API anahtarları, şifreler) için
 * AES-256-GCM şifreleme.
 *
 * Biçim: `enc:v1:<base64(iv[12] | authTag[16] | ciphertext)>`
 * Ön eki olmayan değerler eski düz metin kabul edilir ve olduğu gibi okunur
 * (geriye dönük uyumluluk); bir sonraki kayıtta şifrelenmiş olarak yazılır.
 *
 * Anahtar: `SETTINGS_ENCRYPTION_KEY` ortam değişkeni.
 *  - 64 karakter hex veya 32 baytlık base64 ise doğrudan kullanılır,
 *  - aksi hâlde verilen metnin SHA-256 özeti anahtar olarak türetilir.
 *  - Tanımlı değilse production'da hata fırlatılır, geliştirmede uyarı
 *    verilip sabit bir geliştirme anahtarı kullanılır.
 */

export const ENCRYPTED_PREFIX = "enc:v1:";
/** Admin GET yanıtlarında kayıtlı sırların yerine dönen maske. */
export const SECRET_MASK = "••••••••";

const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const DEV_FALLBACK_KEY = "otobeyinpazari-local-dev-settings-key-change-in-prod";

let cachedKey: { raw: string | undefined; key: Buffer } | null = null;
let warnedMissingKey = false;

export function getSettingsEncryptionKey(): Buffer {
  const raw = process.env.SETTINGS_ENCRYPTION_KEY?.trim() || undefined;
  if (raw && cachedKey && cachedKey.raw === raw) return cachedKey.key;

  let key: Buffer;
  if (!raw) {
    if (process.env.NODE_ENV === "production") {
      throw new Error(
        "SETTINGS_ENCRYPTION_KEY ortam değişkeni tanımlı değil. Production ortamında entegrasyon sırlarını şifrelemek için zorunludur."
      );
    }
    if (!warnedMissingKey) {
      warnedMissingKey = true;
      console.warn(
        "[crypto-secrets] SETTINGS_ENCRYPTION_KEY tanımlı değil; geliştirme anahtarı kullanılıyor. Production'da mutlaka tanımlayın."
      );
    }
    key = crypto.createHash("sha256").update(DEV_FALLBACK_KEY).digest();
  } else if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    key = Buffer.from(raw, "hex");
  } else {
    const b64 = /^[A-Za-z0-9+/_-]+={0,2}$/.test(raw) ? Buffer.from(raw, "base64") : null;
    key =
      b64 && b64.length === 32
        ? b64
        : crypto.createHash("sha256").update(raw, "utf8").digest();
  }

  cachedKey = { raw, key };
  return key;
}

export function isEncryptedSecret(value: string | null | undefined): boolean {
  return typeof value === "string" && value.startsWith(ENCRYPTED_PREFIX);
}

export function encryptSecret(plain: string): string {
  if (!plain) return "";
  if (isEncryptedSecret(plain)) return plain; // çift şifrelemeyi önle
  const iv = crypto.randomBytes(IV_LENGTH);
  const cipher = crypto.createCipheriv("aes-256-gcm", getSettingsEncryptionKey(), iv);
  const ciphertext = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENCRYPTED_PREFIX + Buffer.concat([iv, tag, ciphertext]).toString("base64");
}

/**
 * Şifreli değeri çözer. Ön eki olmayan (eski düz metin) değerleri olduğu gibi
 * döndürür. Anahtar yanlışsa/veri bozuksa boş string döner (sır asla
 * şifreli hâliyle sağlayıcıya gönderilmez).
 */
export function decryptSecret(stored: string | null | undefined): string {
  if (!stored) return "";
  if (!isEncryptedSecret(stored)) return stored;
  // Anahtar eksikse (production) hata yukarı fırlasın; sessizce yutulmasın.
  const key = getSettingsEncryptionKey();
  try {
    const buf = Buffer.from(stored.slice(ENCRYPTED_PREFIX.length), "base64");
    if (buf.length < IV_LENGTH + TAG_LENGTH) throw new Error("kısa veri");
    const iv = buf.subarray(0, IV_LENGTH);
    const tag = buf.subarray(IV_LENGTH, IV_LENGTH + TAG_LENGTH);
    const ciphertext = buf.subarray(IV_LENGTH + TAG_LENGTH);
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
  } catch (err) {
    console.error(
      "[crypto-secrets] Şifreli ayar çözülemedi (SETTINGS_ENCRYPTION_KEY değişmiş olabilir):",
      err instanceof Error ? err.message : err
    );
    return "";
  }
}

/** Dolu bir sır için sabit maske, boş için "" döner. */
export function maskSecret(value: string | null | undefined): string {
  return value ? SECRET_MASK : "";
}

/**
 * Admin formundan gelen sır değerinin "değişiklik yok" anlamına gelip
 * gelmediğini söyler: boş string veya maske (ya da yalnızca • karakterleri).
 */
export function isUnchangedSecretInput(value: string | null | undefined): boolean {
  if (value === undefined || value === null) return true;
  const trimmed = value.trim();
  return trimmed === "" || /^•+$/.test(trimmed);
}
