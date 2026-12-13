import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import {
  guardApplicationRate,
  isHoneypotFilled,
  phoneVariants,
} from "@/lib/application-guards";

const supplierApplicationSchema = z.object({
  companyName: z.string().trim().min(2, "Firma ünvanı en az 2 karakter olmalıdır.").max(160),
  contactName: z.string().trim().min(2, "Yetkili ad soyad zorunludur.").max(120),
  phone: z.string().trim().min(10, "Geçerli bir telefon numarası giriniz.").max(25),
  email: z
    .string()
    .trim()
    .email("Geçerli bir e-posta adresi giriniz.")
    .optional()
    .or(z.literal("")),
  city: z.string().trim().min(2, "Şehir bilgisi zorunludur.").max(60),
  district: z.string().trim().max(60).optional().or(z.literal("")),
  vehicleTypes: z
    .array(z.string().trim().max(40))
    .max(20)
    .default([])
    .transform((items) => items.filter(Boolean)),
  specialtyBrands: z
    .array(z.string().trim().max(40))
    .max(30)
    .default([])
    .transform((items) => items.filter(Boolean)),
  monthlyStock: z.string().trim().max(60).optional().or(z.literal("")),
  note: z.string().trim().max(2000).optional().or(z.literal("")),
  /** Honeypot: insanlar görmez, boş kalmalı. */
  website: z.string().optional(),
});

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Geçersiz istek gövdesi." },
      { status: 400 }
    );
  }

  const limited = await guardApplicationRate(req, "supplier");
  if (limited) return limited;

  // Bot: başarılı gibi yanıt ver ama kaydetme (botu uyarmamak için).
  if (isHoneypotFilled(body)) {
    return NextResponse.json(
      { application: { id: "ok", status: "PENDING" } },
      { status: 201 }
    );
  }

  const parsed = supplierApplicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Başvuru bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const email = data.email ? data.email.toLowerCase() : null;

  const duplicate = await prisma.supplierApplication.findFirst({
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
          "Bu telefon veya e-posta ile değerlendirmede bekleyen bir başvurunuz zaten var. Ekibimiz sizinle iletişime geçecek.",
      },
      { status: 409 }
    );
  }

  const application = await prisma.supplierApplication.create({
    data: {
      companyName: data.companyName,
      contactName: data.contactName,
      phone: data.phone,
      email,
      city: data.city,
      district: data.district || null,
      vehicleTypes: data.vehicleTypes,
      specialtyBrands: data.specialtyBrands,
      monthlyStock: data.monthlyStock || null,
      note: data.note || null,
      status: "PENDING",
    },
    select: {
      id: true,
      companyName: true,
      contactName: true,
      city: true,
      status: true,
    },
  });

  // Operasyon paneline bildirim (dış kanal yok).
  await prisma.notificationLog
    .create({
      data: {
        channel: "PANEL",
        recipient: "OPERATOR_HUB",
        template: "SUPPLIER_APPLICATION",
        message: `Yeni tedarikçi başvurusu: ${application.companyName} (${application.city}) — ${application.contactName}`,
        status: "LOGGED",
      },
    })
    .catch((err) => console.error("[applications/supplier] bildirim yazılamadı:", err));

  return NextResponse.json({ application }, { status: 201 });
}
