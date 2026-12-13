import {
  getIntegrationSettings,
  isNetgsmReady,
  type IntegrationSettingsDTO,
} from "@/lib/settings";

/**
 * SMS sağlayıcı arayüzü. Entegrasyon ayarlarında (DB veya .env) Netgsm
 * yapılandırılmadıysa mesaj GÖNDERİLMEZ; sonuç açıkça "SANDBOX" olarak
 * döner ve NotificationLog'a bu şekilde işlenir (sessiz başarı yok).
 */
export type SmsStatus = "SENT" | "FAILED" | "SANDBOX";

export interface SmsSendResult {
  status: SmsStatus;
  /** FAILED/SANDBOX durumunda açıklama. */
  error?: string;
}

export const SMS_SANDBOX_REASON =
  "SANDBOX MOD: SMS sağlayıcı (Netgsm) yapılandırılmadığı için gerçek mesaj gönderilmedi.";

interface SmsProvider {
  send(phone: string, message: string): Promise<SmsSendResult>;
}

const sandboxProvider: SmsProvider = {
  async send(phone, message) {
    console.warn(`[SMS SANDBOX — gerçek mesaj gitmedi] ${phone}: ${message}`);
    return { status: "SANDBOX", error: SMS_SANDBOX_REASON };
  },
};

/** "0532 123 45 67", "+90532..." → "5321234567" */
export function normalizeTrPhone(raw: string): string {
  return raw.replace(/\D/g, "").replace(/^(0090|90|0)(?=5\d{9}$)/, "");
}

// Netgsm REST v2: https://www.netgsm.com.tr/dokuman/
function createNetgsmProvider(settings: IntegrationSettingsDTO): SmsProvider {
  return {
    async send(phone, message) {
      const auth = Buffer.from(
        `${settings.netgsmUserCode}:${settings.netgsmPassword}`
      ).toString("base64");
      const res = await fetch("https://api.netgsm.com.tr/sms/rest/v2/send", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Basic ${auth}` },
        body: JSON.stringify({
          msgheader: settings.netgsmHeader,
          messages: [{ msg: message, no: normalizeTrPhone(phone) }],
          encoding: "TR",
          iysfilter: "0", // bilgilendirme SMS'i, ticari ileti değil
        }),
        signal: AbortSignal.timeout(8000),
      });
      const data = (await res.json().catch(() => null)) as { code?: string } | null;
      if (res.ok && data?.code === "00") return { status: "SENT" };
      const error = `Netgsm hata: HTTP ${res.status}, kod ${data?.code ?? "-"}`;
      console.error(`[SMS] ${error}`);
      return { status: "FAILED", error };
    },
  };
}

export async function sendSms(phone: string, message: string): Promise<SmsSendResult> {
  try {
    const settings = await getIntegrationSettings();
    const netgsmReady = isNetgsmReady(settings);
    if (settings.smsProvider === "netgsm" && !netgsmReady) {
      console.warn(
        "[SMS] Netgsm seçili ancak kullanıcı kodu/şifre/başlık eksik; SANDBOX moduna düşüldü."
      );
    }
    const provider = netgsmReady ? createNetgsmProvider(settings) : sandboxProvider;
    return await provider.send(phone, message);
  } catch (err) {
    console.error("[SMS] gönderim hatası:", err);
    return {
      status: "FAILED",
      error: err instanceof Error ? err.message.slice(0, 300) : "Bilinmeyen SMS hatası",
    };
  }
}
