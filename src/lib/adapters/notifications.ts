import type { NotificationChannel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { normalizeTrPhone, sendSms } from "@/lib/adapters/sms";
import { getIntegrationSettings, isWhatsAppReady } from "@/lib/settings";

export interface SendNotificationInput {
  channel: NotificationChannel;
  recipient: string;
  template: string;
  message: string;
  relatedInquiryId?: string;
}

/**
 * NotificationLog.status değerleri.
 *  - SENT: sağlayıcı kabul etti
 *  - FAILED: sağlayıcı hata verdi / istek başarısız (yeniden gönderilebilir)
 *  - SANDBOX: sağlayıcı yapılandırılmadı, GERÇEK MESAJ GİTMEDİ
 *  - LOGGED: yalnızca panel bildirimi (dış kanal yok)
 * Eski kayıtlarda görülebilen "SANDBOX_SENT" de sandbox anlamındadır.
 */
export const NOTIFICATION_STATUS = {
  SENT: "SENT",
  FAILED: "FAILED",
  SANDBOX: "SANDBOX",
  LOGGED: "LOGGED",
} as const;
export type NotificationDeliveryStatus =
  (typeof NOTIFICATION_STATUS)[keyof typeof NOTIFICATION_STATUS];

export const LEGACY_SANDBOX_STATUS = "SANDBOX_SENT";

export function isSandboxStatus(status: string): boolean {
  return status === NOTIFICATION_STATUS.SANDBOX || status === LEGACY_SANDBOX_STATUS;
}

export interface DeliveryResult {
  status: NotificationDeliveryStatus;
  error?: string | null;
}

export const WHATSAPP_SANDBOX_REASON =
  "SANDBOX MOD: WhatsApp API (URL/token) yapılandırılmadığı için gerçek mesaj gönderilmedi.";

/**
 * WhatsApp API yapılandırılmışsa gerçek isteği atar. Ayar yoksa SANDBOX,
 * istek başarısızsa FAILED döner (akışı bozmaz, ama sessizce "gönderildi" de demez).
 */
async function sendWhatsApp(
  input: Pick<SendNotificationInput, "recipient" | "message" | "template">
): Promise<DeliveryResult> {
  const settings = await getIntegrationSettings();
  if (!isWhatsAppReady(settings)) {
    console.warn(`[WhatsApp SANDBOX — gerçek mesaj gitmedi] ${input.recipient}: ${input.message}`);
    return { status: "SANDBOX", error: WHATSAPP_SANDBOX_REASON };
  }

  const normalizedPhone = normalizeTrPhone(input.recipient);
  const to = normalizedPhone ? `90${normalizedPhone}` : input.recipient;

  try {
    const res = await fetch(settings.whatsappApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.whatsappApiToken}`,
      },
      body: JSON.stringify({
        to,
        message: input.message,
        template: input.template,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return { status: "SENT" };
    const error = `WhatsApp API hata: HTTP ${res.status}`;
    console.error(`[WhatsApp] ${error}`);
    return { status: "FAILED", error };
  } catch (err) {
    console.error("[WhatsApp] gönderim hatası:", err);
    return {
      status: "FAILED",
      error: err instanceof Error ? err.message.slice(0, 300) : "Bilinmeyen WhatsApp hatası",
    };
  }
}

/** Kanalına göre mesajı iletir; log yazmaz. */
export async function deliverNotification(
  input: Pick<SendNotificationInput, "channel" | "recipient" | "message" | "template">
): Promise<DeliveryResult> {
  if (input.channel === "SMS") {
    const result = await sendSms(input.recipient, input.message);
    return { status: result.status, error: result.error ?? null };
  }
  if (input.channel === "WHATSAPP") {
    return sendWhatsApp(input);
  }
  // Panel bildirimleri yalnızca kaydedilir.
  return { status: "LOGGED" };
}

export async function sendNotification(input: SendNotificationInput) {
  const result = await deliverNotification(input);

  return prisma.notificationLog.create({
    data: {
      channel: input.channel,
      recipient: input.recipient,
      template: input.template,
      message: input.message,
      status: result.status,
      errorMessage: result.error ?? null,
      lastAttemptAt: new Date(),
      relatedInquiryId: input.relatedInquiryId,
    },
  });
}

export type RetryNotificationResult =
  | { ok: true; notification: Awaited<ReturnType<typeof prisma.notificationLog.update>>; previousStatus: string }
  | { ok: false; status: 400 | 404 | 409; error: string };

/**
 * Başarısız (veya sandbox'ta kalmış) bir bildirimi aynı kayıt üzerinden
 * yeniden gönderir; status/errorMessage/retryCount/lastAttemptAt güncellenir.
 */
export async function retryNotification(id: string): Promise<RetryNotificationResult> {
  const log = await prisma.notificationLog.findUnique({ where: { id } });
  if (!log) return { ok: false, status: 404, error: "Bildirim kaydı bulunamadı." };
  if (log.channel !== "SMS" && log.channel !== "WHATSAPP") {
    return { ok: false, status: 400, error: "Yalnızca SMS ve WhatsApp bildirimleri yeniden gönderilebilir." };
  }
  if (log.status === NOTIFICATION_STATUS.SENT) {
    return { ok: false, status: 409, error: "Bu bildirim zaten başarıyla gönderilmiş." };
  }

  const result = await deliverNotification(log);
  const notification = await prisma.notificationLog.update({
    where: { id },
    data: {
      status: result.status,
      errorMessage: result.error ?? null,
      retryCount: { increment: 1 },
      lastAttemptAt: new Date(),
    },
  });
  return { ok: true, notification, previousStatus: log.status };
}

export function buildCustomerQuoteSms(params: {
  partCode: string;
  customerPriceFormatted: string;
  offerUrl: string;
}): string {
  return `Sayın Müşterimiz, aradığınız ${params.partCode} tedarik ağımızda bulunmuştur. Test Onaylı & Faturalı Fiyat: ${params.customerPriceFormatted} (KDV & Tek Tip Kargo Dahil, 14 Gün İade Güvenceli). Güvenli Ödeme Linki: ${params.offerUrl}`;
}

/**
 * Yanıtı bloklamayan bildirim: SMS sağlayıcısı yavaşsa (8 sn timeout)
 * kullanıcının talebi bekletilmez; hata loglanır.
 */
export function notifyAsync(input: SendNotificationInput): void {
  void sendNotification(input).catch((err) => {
    console.error("Notification failed:", err);
  });
}
