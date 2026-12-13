import { NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getSystemSettings } from "@/lib/settings";
import { auditDiff, recordAudit } from "@/lib/audit";

export const dynamic = "force-dynamic";

// Kısmi güncelleme: anahtarlar tek alanla anında kaydedilebilsin.
const updateSettingsSchema = z.object({
  enableCoreExchange: z.boolean(),
  coreDepositAmount: z.number().finite().min(0, "Depozito tutarı negatif olamaz.").max(100000),
  enableVinProgramming: z.boolean(),
  vinProgrammingFee: z.number().finite().min(0, "Programlama ücreti negatif olamaz.").max(100000),
  coreExchangeDescription: z.string().trim().max(600, "Duyuru metni en fazla 600 karakter olabilir.").optional(),
  coreExchangeAskInInquiry: z.boolean().optional(),
  vinProgrammingDescription: z.string().trim().max(600, "Duyuru metni en fazla 600 karakter olabilir.").optional(),
  vinProgrammingAskInInquiry: z.boolean().optional(),
  enableB2bDealers: z.boolean(),
  b2bDiscountPercent: z.number().finite().min(0, "İskonto oranı 0 ile 100 arasında olmalıdır.").max(100, "İskonto oranı %100'ü geçemez."),
}).partial();

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const settings = await getSystemSettings();
  return NextResponse.json({ settings });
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

  const parsed = updateSettingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz ayar verisi.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const before = await getSystemSettings();

  const saved = await prisma.systemSetting.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      enableCoreExchange: data.enableCoreExchange,
      coreDepositAmount: data.coreDepositAmount,
      enableVinProgramming: data.enableVinProgramming,
      vinProgrammingFee: data.vinProgrammingFee,
      coreExchangeDescription: data.coreExchangeDescription,
      coreExchangeAskInInquiry: data.coreExchangeAskInInquiry,
      vinProgrammingDescription: data.vinProgrammingDescription,
      vinProgrammingAskInInquiry: data.vinProgrammingAskInInquiry,
      enableB2bDealers: data.enableB2bDealers,
      b2bDiscountPercent: data.b2bDiscountPercent,
    },
    update: {
      enableCoreExchange: data.enableCoreExchange,
      coreDepositAmount: data.coreDepositAmount,
      enableVinProgramming: data.enableVinProgramming,
      vinProgrammingFee: data.vinProgrammingFee,
      coreExchangeDescription: data.coreExchangeDescription,
      coreExchangeAskInInquiry: data.coreExchangeAskInInquiry,
      vinProgrammingDescription: data.vinProgrammingDescription,
      vinProgrammingAskInInquiry: data.vinProgrammingAskInInquiry,
      enableB2bDealers: data.enableB2bDealers,
      b2bDiscountPercent: data.b2bDiscountPercent,
    },
  });

  // Vitrin ve teklif sayfaları eski ayarla servis edilmesin.
  revalidatePath("/");
  revalidatePath("/teklif/[token]", "page");

  const diff = auditDiff({ ...before }, { ...data });
  if (diff.after && Object.keys(diff.after).length > 0) {
    await recordAudit({
      actor: auth.user,
      action: "SETTINGS_UPDATE",
      entity: "SystemSetting",
      entityId: "default",
      ...diff,
      request: req,
    });
  }

  return NextResponse.json({
    settings: {
      enableCoreExchange: saved.enableCoreExchange,
      coreDepositAmount: saved.coreDepositAmount,
      enableVinProgramming: saved.enableVinProgramming,
      vinProgrammingFee: saved.vinProgrammingFee,
      coreExchangeDescription: saved.coreExchangeDescription,
      coreExchangeAskInInquiry: saved.coreExchangeAskInInquiry,
      vinProgrammingDescription: saved.vinProgrammingDescription,
      vinProgrammingAskInInquiry: saved.vinProgrammingAskInInquiry,
      enableB2bDealers: saved.enableB2bDealers,
      b2bDiscountPercent: saved.b2bDiscountPercent,
    },
  });
}
