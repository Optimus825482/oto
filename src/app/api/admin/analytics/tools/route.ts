import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getGrowthToolSettings } from "@/lib/settings";
import { encryptSecret, isUnchangedSecretInput, maskSecret } from "@/lib/crypto-secrets";
import { recordAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

const updateToolsSchema = z.object({
  clarityProjectId: z
    .string()
    .trim()
    .max(200, "Clarity Project ID en fazla 200 karakter olabilir.")
    .optional(),
  pagespeedApiKey: z
    .string()
    .trim()
    .max(200, "PageSpeed API anahtarı en fazla 200 karakter olabilir.")
    .optional(),
  serpApiKey: z
    .string()
    .trim()
    .max(200, "SerpAPI anahtarı en fazla 200 karakter olabilir.")
    .optional(),
  analyticsRetentionDays: z
    .number()
    .int("Saklama süresi tam sayı olmalıdır.")
    .min(7, "Saklama süresi en az 7 gün olabilir.")
    .max(365, "Saklama süresi en fazla 365 gün olabilir.")
    .optional(),
});

export async function GET() {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const tools = await getGrowthToolSettings();
  return NextResponse.json({
    tools: {
      ...tools,
      pagespeedApiKey: maskSecret(tools.pagespeedApiKey),
      serpApiKey: maskSecret(tools.serpApiKey),
    },
  });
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

  const parsed = updateToolsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz araç ayarı.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const updateData: Record<string, unknown> = {};
  if (parsed.data.clarityProjectId !== undefined) {
    updateData.clarityProjectId = parsed.data.clarityProjectId;
  }
  if (parsed.data.analyticsRetentionDays !== undefined) {
    updateData.analyticsRetentionDays = parsed.data.analyticsRetentionDays;
  }
  if (
    parsed.data.pagespeedApiKey !== undefined &&
    !isUnchangedSecretInput(parsed.data.pagespeedApiKey)
  ) {
    updateData.pagespeedApiKey = parsed.data.pagespeedApiKey
      ? encryptSecret(parsed.data.pagespeedApiKey)
      : "";
  }
  if (
    parsed.data.serpApiKey !== undefined &&
    !isUnchangedSecretInput(parsed.data.serpApiKey)
  ) {
    updateData.serpApiKey = parsed.data.serpApiKey
      ? encryptSecret(parsed.data.serpApiKey)
      : "";
  }

  try {
    await prisma.systemSetting.upsert({
      where: { id: "default" },
      create: { id: "default", ...updateData },
      update: updateData,
    });
  } catch {
    return NextResponse.json(
      { error: "Araç entegrasyon ayarları kaydedilemedi." },
      { status: 500 }
    );
  }

  await recordAudit({
    actor: auth.user,
    action: "GROWTH_TOOLS_UPDATE",
    entity: "SystemSetting",
    entityId: "default",
    after: {
      clarityProjectId: updateData.clarityProjectId,
      analyticsRetentionDays: updateData.analyticsRetentionDays,
      pagespeedKeyUpdated: updateData.pagespeedApiKey !== undefined,
      serpKeyUpdated: updateData.serpApiKey !== undefined,
    },
    request: req,
  });

  const tools = await getGrowthToolSettings();
  return NextResponse.json({
    tools: {
      ...tools,
      pagespeedApiKey: maskSecret(tools.pagespeedApiKey),
      serpApiKey: maskSecret(tools.serpApiKey),
    },
  });
}
