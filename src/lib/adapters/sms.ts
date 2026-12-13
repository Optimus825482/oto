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
  /** Netgsm jobid: teslimat raporu sorgulamak için saklanır. */
  jobId?: string;
  /** true: mesaj sağlayıcıya ulaşmadı, tekrar denemek güvenli. */
  retryable?: boolean;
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

// Netgsm REST v2 (resmi SDK @netgsm/sms kaynağına göre; doküman SPA olduğundan
// canlıya geçmeden https://www.netgsm.com.tr/dokuman/ ile teyit edin).
const NETGSM_BASE = "https://api.netgsm.com.tr";

/** Netgsm gönderim/OTP hata kodları → Türkçe açıklama. */
export const NETGSM_ERRORS: Record<string, string> = {
  "20": "Mesaj metni hatalı veya karakter sınırı aşıldı.",
  "30": "Kullanıcı adı/şifre hatalı, API yetkisi yok veya sunucu IP'si izinli değil.",
  "40": "Mesaj başlığı (gönderici adı) Netgsm'de tanımlı değil.",
  "41": "Mesaj başlığı geçersiz.",
  "50": "Hesap IYS kontrollü gönderim yapamıyor.",
  "51": "Aboneliğe ait IYS marka bilgisi yok.",
  "60": "Yetersiz OTP/SMS kredisi veya kayıt bulunamadı.",
  "70": "Hatalı sorgu: parametre eksik veya yanlış.",
  "80": "Gönderim sınırı aşıldı.",
  "85": "Aynı numaraya dakikada çok fazla gönderim.",
  "100": "Netgsm sistem hatası.",
  "101": "Netgsm sistem hatası.",
};
/** Mesajın Netgsm'e hiç ulaşmadığı, güvenle tekrar denenebilecek kodlar. */
export const NETGSM_RETRYABLE = new Set(["80", "85", "100", "101"]);

export interface NetgsmCredentials {
  userCode: string;
  password: string;
  header: string;
}

function netgsmAuth(c: NetgsmCredentials) {
  return `Basic ${Buffer.from(`${c.userCode}:${c.password}`).toString("base64")}`;
}

/**
 * Tek mesaj gönderimi. otp=true → /sms/rest/v2/otp (hızlı rota, IYS yok,
 * ayrı OTP kredisi, ≤160 karakter). Zaman aşımında otomatik tekrar YOK:
 * Netgsm mesajı kuyruğa almış olabilir, tekrar çift SMS üretir.
 */
export async function netgsmSend(
  c: NetgsmCredentials,
  phone: string,
  message: string,
  opts: { otp?: boolean; fetchImpl?: typeof fetch } = {}
): Promise<SmsSendResult> {
  const doFetch = opts.fetchImpl ?? fetch;
  const no = normalizeTrPhone(phone);
  if (!/^5\d{9}$/.test(no)) return { status: "FAILED", error: "Geçersiz GSM numarası." };
  const body = opts.otp
    ? { msgheader: c.header, msg: message, no, appname: "otobeyin" }
    : {
        msgheader: c.header,
        messages: [{ msg: message, no }],
        encoding: "TR",
        iysfilter: "0", // bilgilendirme SMS'i, ticari ileti değil
        appname: "otobeyin",
      };
  let res: Response;
  try {
    res = await doFetch(`${NETGSM_BASE}/sms/rest/v2/${opts.otp ? "otp" : "send"}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: netgsmAuth(c) },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch (err) {
    const error = `Netgsm'e ulaşılamadı/sonuç alınamadı: ${err instanceof Error ? err.message : String(err)}`;
    console.error(`[SMS] ${error}`);
    return { status: "FAILED", error };
  }
  // Reddedilen istekler HTTP 4xx ile gelebilir; gövde her durumda okunur.
  const data = (await res.json().catch(() => null)) as
    | { code?: string | number; jobid?: string | number; description?: string }
    | null;
  const code = data?.code === undefined ? "" : String(data.code);
  // "00" = Netgsm kabul etti. jobid gelmese de SENT sayılır: FAILED işaretlemek
  // yeniden gönderimde müşteriye ikinci SMS'e yol açar.
  if (code === "00") {
    return data?.jobid === undefined
      ? { status: "SENT" }
      : { status: "SENT", jobId: String(data.jobid) };
  }
  const reason = NETGSM_ERRORS[code] ?? data?.description ?? "bilinmeyen yanıt";
  const error = `Netgsm hata: HTTP ${res.status}, kod ${code || "-"} (${reason})`;
  console.error(`[SMS] ${error}`);
  return { status: "FAILED", error, retryable: NETGSM_RETRYABLE.has(code) };
}

/** Teslimat raporu (jobid ile). Dakikada en fazla 10 sorgu. */
export async function netgsmReport(
  c: NetgsmCredentials,
  jobIds: string[],
  fetchImpl: typeof fetch = fetch
): Promise<unknown> {
  const res = await fetchImpl(`${NETGSM_BASE}/sms/rest/v2/report`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: netgsmAuth(c) },
    body: JSON.stringify({ jobids: jobIds, appname: "otobeyin", pagenumber: 0, pagesize: 100 }),
    signal: AbortSignal.timeout(10000),
  });
  return res.json().catch(() => null);
}

/** Kimlik bilgisi doğrulama: kredi harcamaz (onaylı başlıkları listeler). */
export async function netgsmCheckCredentials(
  c: NetgsmCredentials,
  fetchImpl: typeof fetch = fetch
): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetchImpl(`${NETGSM_BASE}/sms/rest/v2/msgheader?appname=otobeyin`, {
      headers: { Authorization: netgsmAuth(c) },
      signal: AbortSignal.timeout(8000),
    });
    const data = (await res.json().catch(() => null)) as { code?: string | number } | null;
    const code = data?.code === undefined ? "" : String(data.code);
    if (res.ok && (code === "00" || code === "")) return { ok: true };
    return { ok: false, error: NETGSM_ERRORS[code] ?? `HTTP ${res.status}` };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function createNetgsmProvider(settings: IntegrationSettingsDTO, otp: boolean): SmsProvider {
  const creds = {
    userCode: settings.netgsmUserCode,
    password: settings.netgsmPassword,
    header: settings.netgsmHeader,
  };
  return { send: (phone, message) => netgsmSend(creds, phone, message, { otp }) };
}

export async function sendSms(
  phone: string,
  message: string,
  opts: { otp?: boolean } = {}
): Promise<SmsSendResult> {
  try {
    const settings = await getIntegrationSettings();
    const netgsmReady = isNetgsmReady(settings);
    if (settings.smsProvider === "netgsm" && !netgsmReady) {
      console.warn(
        "[SMS] Netgsm seçili ancak kullanıcı kodu/şifre/başlık eksik; SANDBOX moduna düşüldü."
      );
    }
    const provider = netgsmReady ? createNetgsmProvider(settings, Boolean(opts.otp)) : sandboxProvider;
    return await provider.send(phone, message);
  } catch (err) {
    console.error("[SMS] gönderim hatası:", err);
    return {
      status: "FAILED",
      error: err instanceof Error ? err.message.slice(0, 300) : "Bilinmeyen SMS hatası",
    };
  }
}
