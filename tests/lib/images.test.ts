import { describe, it, expect } from "vitest";
import { parseImageDataUrl, MAX_IMAGE_BYTES } from "@/lib/images";

// 1x1 şeffaf PNG
const PNG_1X1 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==";

// Yalnız magic byte'ları doğru olan minimal JPEG ve WebP başlıkları
const JPEG_HEADER = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0]).toString(
  "base64"
);
const WEBP_HEADER = Buffer.from([
  0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 0, 0, 0, 0,
]).toString("base64");

const dataUrl = (mime: string, payload: string) =>
  `data:${mime};base64,${payload}`;

describe("Görsel Data URL Doğrulama", () => {
  it("geçerli PNG'yi kabul eder", () => {
    const parsed = parseImageDataUrl(dataUrl("image/png", PNG_1X1));
    expect(parsed).not.toBeNull();
    expect(parsed?.ext).toBe("png");
    expect(parsed?.mime).toBe("image/png");
  });

  it("geçerli JPEG ve WebP başlıklarını kabul eder", () => {
    expect(parseImageDataUrl(dataUrl("image/jpeg", JPEG_HEADER))?.ext).toBe(
      "jpg"
    );
    expect(parseImageDataUrl(dataUrl("image/webp", WEBP_HEADER))?.ext).toBe(
      "webp"
    );
  });

  it("izin verilmeyen formatı reddeder", () => {
    expect(parseImageDataUrl(dataUrl("image/gif", PNG_1X1))).toBeNull();
    expect(parseImageDataUrl(dataUrl("image/svg+xml", "PHN2Zz4"))).toBeNull();
  });

  it("mime ile magic byte uyuşmazsa reddeder", () => {
    expect(parseImageDataUrl(dataUrl("image/png", JPEG_HEADER))).toBeNull();
    expect(
      parseImageDataUrl(
        dataUrl(
          "image/webp",
          Buffer.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x41, 0x56, 0x49, 0x20]).toString(
            "base64"
          )
        )
      )
    ).toBeNull();
  });

  it("bozuk / aşırı uzun / tipi yanlış girdileri reddeder", () => {
    expect(parseImageDataUrl("")).toBeNull();
    expect(parseImageDataUrl("https://example.com/a.jpg")).toBeNull();
    expect(parseImageDataUrl("data:image/png;base64,!!!!")).toBeNull();
    expect(
      parseImageDataUrl("A".repeat(MAX_IMAGE_BYTES * 1.4 + 4096))
    ).toBeNull();
    expect(
      parseImageDataUrl(123 as unknown as string)
    ).toBeNull();
  });
});
