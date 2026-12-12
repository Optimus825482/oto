import { getIntegrationSettings, type IntegrationSettingsDTO } from "@/lib/settings";

/**
 * SMS sağlayıcı arayüzü. Entegrasyon ayarlarında (DB veya .env) Netgsm
 * yapılandırılmadıysa mesajlar gönderilmez, yalnızca sunucu loguna yazılır.
 */
export type SmsStatus = "SENT" | "FAILED" | "SANDBOX_SENT";

interface SmsProvider {
  send(phone: string, message: string): Promise<SmsStatus>;
}

const consoleProvider: SmsProvider = {
  async send(phone, message) {
    console.log(`[SMS sandbox] ${phone}: ${message}`);
    return "SANDBOX_SENT";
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
      if (res.ok && data?.code === "00") return "SENT";
      console.error(`[SMS] Netgsm hata: HTTP ${res.status}, kod ${data?.code ?? "-"}`);
      return "FAILED";
    },
  };
}

export async function sendSms(phone: string, message: string): Promise<SmsStatus> {
  const settings = await getIntegrationSettings();
  const netgsmReady = Boolean(
    settings.netgsmUserCode && settings.netgsmPassword && settings.netgsmHeader
  );
  if (settings.smsProvider === "netgsm" && !netgsmReady) {
    console.warn("[SMS] Netgsm seçili ancak kullanıcı kodu/şifre/başlık eksik; sandbox kullanılıyor.");
  }

  const provider =
    settings.smsProvider === "netgsm" && netgsmReady
      ? createNetgsmProvider(settings)
      : consoleProvider;
  try {
    return await provider.send(phone, message);
  } catch (err) {
    console.error("[SMS] gönderim hatası:", err);
    return "FAILED";
  }
}
