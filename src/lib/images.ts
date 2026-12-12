import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";

/**
 * Görsel yükleme yardımcıları.
 *
 * Akış: istemci fotoğrafı sıkıştırıp data URL olarak gönderir -> burada
 * boyut ve magic-byte doğrulaması yapılır -> rastgele adla public/uploads
 * altına yazılır -> statik olarak sunulur.
 *
 * NOT: Tek konteyner deployment'ta public/uploads kalıcı değildir; üretime
 * geçişte birim volume (ör. /app/public/uploads) veya nesne depolama (S3)
 * adapter'ı eklenmelidir. Adapter buradan tek noktadan değiştirilir.
 */

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

type AllowedType = {
  mime: string;
  ext: string;
  magic: number[];
  extraCheck?: (buffer: Buffer) => boolean;
};

const ALLOWED_TYPES: AllowedType[] = [
  { mime: "image/jpeg", ext: "jpg", magic: [0xff, 0xd8, 0xff] },
  { mime: "image/png", ext: "png", magic: [0x89, 0x50, 0x4e, 0x47] },
  {
    mime: "image/webp",
    ext: "webp",
    magic: [0x52, 0x49, 0x46, 0x46], // RIFF
    extraCheck: (buffer) => buffer.subarray(8, 12).toString("ascii") === "WEBP",
  },
];

const DATA_URL_PATTERN = /^data:(image\/[a-z+.-]+);base64,([a-z0-9+/=\s]+)$/i;
const FOLDER_PATTERN = /^[a-z0-9-]{2,30}$/;

export type ParsedImage = {
  buffer: Buffer;
  mime: string;
  ext: string;
};

/** Data URL'yi doğrular; geçersizse null döner (hata fırlatmaz). */
export function parseImageDataUrl(dataUrl: string): ParsedImage | null {
  if (typeof dataUrl !== "string" || dataUrl.length > MAX_IMAGE_BYTES * 1.4 + 1024) {
    return null;
  }

  const match = DATA_URL_PATTERN.exec(dataUrl.trim());
  if (!match) return null;

  const mime = match[1].toLowerCase();
  const allowed = ALLOWED_TYPES.find((type) => type.mime === mime);
  if (!allowed) return null;

  let buffer: Buffer;
  try {
    buffer = Buffer.from(match[2].replace(/\s/g, ""), "base64");
  } catch {
    return null;
  }

  if (!buffer.length || buffer.length > MAX_IMAGE_BYTES) return null;

  const magicOk = allowed.magic.every((byte, index) => buffer[index] === byte);
  if (!magicOk) return null;
  if (allowed.extraCheck && !allowed.extraCheck(buffer)) return null;

  return { buffer, mime: allowed.mime, ext: allowed.ext };
}

function uploadsRoot(): string {
  return path.join(process.cwd(), "public", "uploads");
}

/** Tek data URL'yi diske yazar; statik URL döndürür. */
export async function saveImageFromDataUrl(
  dataUrl: string,
  folder: string
): Promise<string> {
  if (!FOLDER_PATTERN.test(folder)) {
    throw new Error("Geçersiz görsel klasörü.");
  }

  const parsed = parseImageDataUrl(dataUrl);
  if (!parsed) {
    throw new Error(
      "Görsel geçersiz. Yalnızca JPG, PNG veya WebP (maks. 5 MB) yükleyebilirsiniz."
    );
  }

  const fileName = `${crypto.randomBytes(16).toString("hex")}.${parsed.ext}`;
  const directory = path.join(uploadsRoot(), folder);

  await fs.mkdir(directory, { recursive: true });
  await fs.writeFile(path.join(directory, fileName), parsed.buffer);

  return `/uploads/${folder}/${fileName}`;
}

/**
 * Birden fazla data URL'yi kaydeder. Bir görsel geçersizse önce kaydedilenler
 * silinir (kısmi kayıt oluşmaz) ve hata fırlatılır.
 */
export async function saveImagesFromDataUrls(
  dataUrls: string[],
  folder: string,
  maxCount: number
): Promise<string[]> {
  if (!Array.isArray(dataUrls) || dataUrls.length === 0) return [];
  if (dataUrls.length > maxCount) {
    throw new Error(`En fazla ${maxCount} görsel yükleyebilirsiniz.`);
  }

  const saved: string[] = [];
  try {
    for (const dataUrl of dataUrls) {
      const url = await saveImageFromDataUrl(dataUrl, folder);
      saved.push(url);
    }
  } catch (error) {
    await Promise.allSettled(
      saved.map((url) =>
        fs.unlink(path.join(uploadsRoot(), url.replace(/^\/uploads\//, "")))
      )
    );
    throw error;
  }

  return saved;
}
