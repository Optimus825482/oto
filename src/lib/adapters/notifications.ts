import type { NotificationChannel } from "@prisma/client";
import { prisma } from "@/lib/db";
import { sendSms } from "@/lib/adapters/sms";
import { getIntegrationSettings } from "@/lib/settings";

export interface SendNotificationInput {
  channel: NotificationChannel;
  recipient: string;
  template: string;
  message: string;
  relatedInquiryId?: string;
}

/**
 * WhatsApp API yapılandırılmışsa gerçek isteği atar; ayar yoksa veya istek
 * başarısız olursa sandbox durumuna düşer (akışı bozmaz).
 */
async function sendWhatsApp(input: SendNotificationInput): Promise<string> {
  const settings = await getIntegrationSettings();
  if (!settings.whatsappApiUrl || !settings.whatsappApiToken) {
    console.log(`[WhatsApp sandbox] ${input.recipient}: ${input.message}`);
    return "SANDBOX_SENT";
  }

  try {
    const res = await fetch(settings.whatsappApiUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${settings.whatsappApiToken}`,
      },
      body: JSON.stringify({
        to: input.recipient,
        message: input.message,
        template: input.template,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) return "SENT";
    console.error(`[WhatsApp] gönderim hatası: HTTP ${res.status}`);
    return "SANDBOX_SENT";
  } catch (err) {
    console.error("[WhatsApp] gönderim hatası:", err);
    return "SANDBOX_SENT";
  }
}

export async function sendNotification(input: SendNotificationInput) {
  // SMS ve WhatsApp gerçek sağlayıcıya gider; panel bildirimleri yalnızca kaydedilir.
  const status =
    input.channel === "SMS"
      ? await sendSms(input.recipient, input.message)
      : input.channel === "WHATSAPP"
      ? await sendWhatsApp(input)
      : "SANDBOX_SENT";

  return prisma.notificationLog.create({
    data: {
      channel: input.channel,
      recipient: input.recipient,
      template: input.template,
      message: input.message,
      status,
      relatedInquiryId: input.relatedInquiryId,
    },
  });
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
