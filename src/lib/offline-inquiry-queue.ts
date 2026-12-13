/**
 * Çevrimdışı talep kuyruğu.
 * İnternet yokken oluşturulan talepler localStorage'da bekletilir ve
 * bağlantı geri geldiğinde sırayla /api/inquiries adresine gönderilir.
 */

export interface InquiryPayload {
  customerPhone: string;
  customerName?: string;
  partCode?: string;
  vin?: string;
  category: string;
  brand?: string;
  note?: string;
}

export interface QueuedInquiry {
  id: string;
  payload: InquiryPayload;
  createdAt: number;
  /** Sunucu SMS doğrulaması istedi: otomatik gönderilemez, kullanıcı formdan tamamlamalı. */
  needsVerification?: boolean;
}

const STORAGE_KEY = "obp_inquiry_queue_v1";
const MAX_QUEUE = 10;

let flushing = false;

function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `inq_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
}

function samePayload(a: InquiryPayload, b: InquiryPayload): boolean {
  return (
    a.customerPhone.trim() === b.customerPhone.trim() &&
    (a.partCode ?? "").trim().toLowerCase() ===
      (b.partCode ?? "").trim().toLowerCase() &&
    (a.vin ?? "").trim().toUpperCase() === (b.vin ?? "").trim().toUpperCase()
  );
}

function writeInquiryQueue(queue: QueuedInquiry[]): void {
  if (typeof window === "undefined") return;
  try {
    if (queue.length === 0) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Depolama erişilemez/dolu: kuyruk yazılamadı, akış devam eder.
  }
}

function clearInquiryQueue(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // yoksay
  }
}

export function readInquiryQueue(): QueuedInquiry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      clearInquiryQueue();
      return [];
    }
    return parsed.filter(
      (item): item is QueuedInquiry =>
        Boolean(item) &&
        typeof (item as QueuedInquiry).id === "string" &&
        typeof (item as QueuedInquiry).createdAt === "number" &&
        Boolean((item as QueuedInquiry).payload) &&
        typeof (item as QueuedInquiry).payload.customerPhone === "string"
    );
  } catch {
    clearInquiryQueue();
    return [];
  }
}

export function enqueueInquiry(payload: InquiryPayload): QueuedInquiry | null {
  if (typeof window === "undefined") return null;

  const queue = readInquiryQueue();
  if (queue.some((item) => samePayload(item.payload, payload))) {
    return null;
  }

  const entry: QueuedInquiry = {
    id: createId(),
    payload,
    createdAt: Date.now(),
  };
  writeInquiryQueue([entry, ...queue].slice(0, MAX_QUEUE));
  return entry;
}

function markNeedsVerification(id: string): void {
  writeInquiryQueue(
    readInquiryQueue().map((item) =>
      item.id === id ? { ...item, needsVerification: true } : item
    )
  );
}

/** Telefon doğrulaması bekleyen (otomatik gönderilemeyen) kuyruk kayıtları. */
export function readQueuedNeedingVerification(): QueuedInquiry[] {
  return readInquiryQueue().filter((item) => item.needsVerification);
}

export function removeQueuedInquiry(id: string): void {
  if (typeof window === "undefined") return;
  writeInquiryQueue(readInquiryQueue().filter((item) => item.id !== id));
}

export async function flushInquiryQueue(): Promise<{
  sent: string[];
  failed: number;
  needsVerification: number;
}> {
  if (typeof window === "undefined" || flushing) {
    return { sent: [], failed: 0, needsVerification: 0 };
  }

  const queue = readInquiryQueue();
  const pending = queue.filter((item) => !item.needsVerification);
  if (pending.length === 0) {
    return { sent: [], failed: 0, needsVerification: queue.length };
  }

  flushing = true;
  const sent: string[] = [];
  let failed = 0;
  let needsVerification = queue.length - pending.length;

  try {
    for (const item of pending) {
      try {
        const res = await fetch("/api/inquiries", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(item.payload),
        });

        // SMS doğrulaması gerekli: talebi silme, kullanıcı formdan doğrulayıp göndersin.
        if (res.status === 403) {
          const body = (await res.json().catch(() => null)) as { code?: string } | null;
          if (body?.code === "PHONE_VERIFICATION_REQUIRED") {
            markNeedsVerification(item.id);
            needsVerification += 1;
            continue;
          }
        }

        // 4xx: kalıcı doğrulama hatası — tekrar denemek anlamsız, kuyruktan çıkar.
        if (!res.ok) {
          failed += 1;
          if (res.status >= 400 && res.status < 500) {
            removeQueuedInquiry(item.id);
          }
          continue;
        }

        // Sunucu talebi kabul etti; yanıt gövdesi okunamasa bile kuyruktan çıkar
        // (aksi halde tekrar deneme aynı talebi ikinci kez oluşturur).
        removeQueuedInquiry(item.id);
        try {
          const data = await res.json();
          if (typeof data?.inquiry?.code === "string") {
            sent.push(data.inquiry.code);
          }
        } catch {
          // gövde yok/parse edilemedi: talep yine de gönderildi
        }
      } catch {
        // Ağ hatası: kayıt kuyrukta kalır, sonraki denemede gönderilir.
        failed += 1;
      }
    }
  } finally {
    flushing = false;
  }

  return { sent, failed, needsVerification };
}
