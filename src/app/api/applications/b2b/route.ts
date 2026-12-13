import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { getSystemSettings } from "@/lib/settings";
import {
  guardApplicationRate,
  isHoneypotFilled,
  phoneVariants,
} from "@/lib/application-guards";

/** B2B bayi (servis/usta) başvurusu. Ayarlarda enableB2bDealers kapalıysa 404. */
const b2bApplicationSchema = z.object({
  companyName: z.string().trim().min(2, "Firma / servis adı en az 2 karakter olmalıdır.").max(160),
  taxNumber: z
    .string()
    .trim()
    .regex(/^\d{10,11}$/, "Vergi no 10 (VKN) veya 11 (TCKN) haneli olmalıdır.")
    .optional()
    .or(z.literal("")),
  contactName: z.string().trim().min(2, "Yetkili ad soyad zorunludur.").max(120),
  phone: z.string().trim().min(10, "Geçerli bir telefon numarası giriniz.").max(25),
  email: z
    .string()
    .trim()
    .email("Geçerli bir e-posta adresi giriniz.")
    .optional()
    .or(z.literal("")),
  city: z.string().trim().min(2, "Şehir bilgisi zorunludur.").max(60),
  note: z.string().trim().max(2000).optional().or(z.literal("")),
  website: z.string().optional(),
});

async function b2bEnabled(): Promise<{ enabled: boolean; discountPercent: number }> {
  const settings = await getSystemSettings();
  return {
    enabled: settings.enableB2bDealers,
    discountPercent: settings.b2bDiscountPercent,
  };
}

/** Sayfanın ihtiyaç duyduğu genel bilgi (indirim oranı). */
export async function GET() {
  const { enabled, discountPercent } = await b2bEnabled();
  if (!enabled) {
    return NextResponse.json({ error: "Bulunamadı." }, { status: 404 });
  }
  return NextResponse.json({ enabled, discountPercent });
}

export async function POST(req: Request) {
  const { enabled } = await b2bEnabled();
  if (!enabled) {
    return NextResponse.json({ error: "Bulunamadı." }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }

  const limited = await guardApplicationRate(req, "b2b");
  if (limited) return limited;

  if (isHoneypotFilled(body)) {
    return NextResponse.json({ application: { id: "ok", status: "PENDING" } }, { status: 201 });
  }

  const parsed = b2bApplicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Başvuru bilgileri geçersiz." },
      { status: 400 }
    );
  }
  const data = parsed.data;
  const email = data.email ? data.email.toLowerCase() : null;

  const duplicate = await prisma.b2BApplication.findFirst({
    where: {
      status: "PENDING",
      OR: [
        { phone: { in: phoneVariants(data.phone) } },
        ...(email ? [{ email: { equals: email, mode: "insensitive" as const } }] : []),
      ],
    },
    select: { id: true },
  });
  if (duplicate) {
    return NextResponse.json(
      {
        error:
          "Bu telefon veya e-posta ile değerlendirmede bekleyen bir bayi başvurunuz zaten var.",
      },
      { status: 409 }
    );
  }

  const application = await prisma.b2BApplication.create({
    data: {
      serviceName: data.companyName,
      taxNumber: data.taxNumber || null,
      contactName: data.contactName,
      phone: data.phone,
      email,
      city: data.city,
      note: data.note || null,
      status: "PENDING",
    },
    select: { id: true, serviceName: true, city: true, status: true },
  });

  await prisma.notificationLog
    .create({
      data: {
        channel: "PANEL",
        recipient: "OPERATOR_HUB",
        template: "B2B_APPLICATION",
        message: `Yeni B2B bayi başvurusu: ${application.serviceName} (${application.city}) — ${data.contactName}`,
        status: "LOGGED",
      },
    })
    .catch((err) => console.error("[applications/b2b] bildirim yazılamadı:", err));

  return NextResponse.json({ application }, { status: 201 });
}
