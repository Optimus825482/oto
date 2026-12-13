import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { recordAudit } from "@/lib/audit";
import {
  getIntegrationSettingsForAdmin,
  saveIntegrationSettings,
  SECRET_INTEGRATION_FIELDS,
} from "@/lib/settings";

export const dynamic = "force-dynamic";

// Sır alanları: boş veya maske (••••) gönderilirse mevcut değer korunur.
// Açıkça silmek için `clearSecrets: ["cargoApiKey", ...]` gönderilir.
const updateIntegrationsSchema = z.object({
  smsProvider: z.string().trim().max(200, "SMS sağlayıcı en fazla 200 karakter olabilir.").optional(),
  netgsmUserCode: z.string().trim().max(200, "Netgsm kullanıcı kodu en fazla 200 karakter olabilir.").optional(),
  netgsmPassword: z.string().max(500, "Netgsm şifresi en fazla 500 karakter olabilir.").optional(),
  netgsmHeader: z.string().trim().max(200, "Netgsm mesaj başlığı en fazla 200 karakter olabilir.").optional(),
  whatsappApiUrl: z.string().trim().max(200, "WhatsApp API URL en fazla 200 karakter olabilir.").optional(),
  whatsappApiToken: z.string().max(500, "WhatsApp API token en fazla 500 karakter olabilir.").optional(),
  cargoProvider: z.string().trim().max(200, "Kargo sağlayıcı en fazla 200 karakter olabilir.").optional(),
  cargoApiKey: z.string().max(500, "Kargo API anahtarı en fazla 500 karakter olabilir.").optional(),
  cargoApiSecret: z.string().max(500, "Kargo API gizli anahtarı en fazla 500 karakter olabilir.").optional(),
  vinApiUrl: z.string().trim().max(200, "VIN API URL en fazla 200 karakter olabilir.").optional(),
  vinApiKey: z.string().max(500, "VIN API anahtarı en fazla 500 karakter olabilir.").optional(),
  clearSecrets: z.array(z.enum(SECRET_INTEGRATION_FIELDS)).max(20).optional(),
});

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  return NextResponse.json(await getIntegrationSettingsForAdmin());
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = updateIntegrationsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz entegrasyon ayarı.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { clearSecrets, ...data } = parsed.data;
  const result = await saveIntegrationSettings(data, { clearSecrets });

  if (result.changedFields.length > 0) {
    await recordAudit({
      actor: auth.user,
      action: "INTEGRATIONS_UPDATE",
      entity: "SystemSetting",
      entityId: "default",
      before: result.before,
      after: result.after,
      request: req,
    });
  }

  return NextResponse.json(await getIntegrationSettingsForAdmin());
}
