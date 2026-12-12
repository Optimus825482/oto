/**
 * İstemci tarafı görsel sıkıştırma.
 * Yüklemeden önce en uzun kenarı 1280px'e indirir, beyaz zemin üzerine
 * JPEG (0.85) olarak yeniden kodlar; data URL döner.
 */

export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
const MAX_DIMENSION = 1280;
const JPEG_QUALITY = 0.85;
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];

export function isAcceptedImage(file: File): boolean {
  return ACCEPTED_TYPES.includes(file.type);
}

export function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!isAcceptedImage(file)) {
      reject(new Error("Yalnızca JPG, PNG veya WebP görsel yükleyebilirsiniz."));
      return;
    }
    if (file.size > MAX_PHOTO_BYTES) {
      reject(new Error("Görsel 15 MB'den büyük olamaz."));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Görsel okunamadı."));
    reader.onload = () => {
      const source = String(reader.result ?? "");
      const image = new Image();
      image.onerror = () => reject(new Error("Görsel açılamadı."));
      image.onload = () => {
        try {
          const scale = Math.min(
            1,
            MAX_DIMENSION / Math.max(image.width, image.height)
          );
          const width = Math.max(1, Math.round(image.width * scale));
          const height = Math.max(1, Math.round(image.height * scale));

          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;

          const context = canvas.getContext("2d");
          if (!context) {
            reject(new Error("Görsel işlenemedi."));
            return;
          }

          // Şeffaf PNG'lerde siyah zemin oluşmasın
          context.fillStyle = "#ffffff";
          context.fillRect(0, 0, width, height);
          context.drawImage(image, 0, 0, width, height);

          resolve(canvas.toDataURL("image/jpeg", JPEG_QUALITY));
        } catch {
          reject(new Error("Görsel sıkıştırılamadı."));
        }
      };
      image.src = source;
    };
    reader.readAsDataURL(file);
  });
}
