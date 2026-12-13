import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";

const updateSupplierSchema = z.object({
  companyName: z
    .string()
    .trim()
    .min(2, "Firma adı en az 2 karakter olmalıdır.")
    .optional(),
  contactName: z
    .string()
    .trim()
    .min(2, "Yetkili adı en az 2 karakter olmalıdır.")
    .optional(),
  email: z
    .string()
    .trim()
    .email("Geçerli bir e-posta adresi giriniz.")
    .optional(),
  phone: z
    .string()
    .trim()
    .min(10, "Telefon en az 10 karakter olmalıdır.")
    .optional(),
  city: z.string().trim().min(2, "Şehir en az 2 karakter olmalıdır.").optional(),
  district: z.string().trim().optional(),
  taxNumber: z.string().trim().optional(),
  iban: z
    .string()
    .trim()
    .refine(
      (v) => !v || /^TR\d{24}$/.test(v.replace(/\s+/g, "").toUpperCase()),
      "Geçersiz IBAN formatı (TR + 24 rakam olmalıdır)."
    )
    .optional(),
  isApproved: z.boolean().optional(),
  isActive: z.boolean().optional(),
  password: z
    .union([z.string().min(8, "Şifre en az 8 karakter olmalıdır."), z.literal("")])
    .optional(),
});

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === "P2002"
  );
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = updateSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz tedarikçi güncelleme verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.supplierProfile.findUnique({
    where: { id },
    include: { user: { select: { id: true } } },
  });
  if (!existing) {
    return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
  }

  const data = parsed.data;
  const email = data.email?.toLowerCase();

  if (email) {
    const emailOwner = await prisma.user.findFirst({
      where: { email: { equals: email, mode: "insensitive" } },
      select: { id: true },
    });
    if (emailOwner && emailOwner.id !== existing.userId) {
      return NextResponse.json(
        { error: "Bu e-posta adresi başka bir kullanıcıya ait." },
        { status: 409 }
      );
    }
  }

  const passwordHash =
    data.password && data.password.length > 0
      ? await hashPassword(data.password)
      : undefined;

  const shouldRevokeSessions = Boolean(passwordHash || email);
  try {
    const supplier = await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existing.userId },
        data: {
          email,
          fullName: data.contactName,
          phone: data.phone,
          passwordHash,
          isActive: data.isActive,
          ...(shouldRevokeSessions ? { tokenVersion: { increment: 1 } } : {}),
        },
      });

      return tx.supplierProfile.update({
        where: { id },
        data: {
          companyName: data.companyName,
          city: data.city,
          district: data.district !== undefined ? emptyToNull(data.district) : undefined,
          taxNumber:
            data.taxNumber !== undefined ? emptyToNull(data.taxNumber) : undefined,
          iban: data.iban !== undefined ? emptyToNull(data.iban) : undefined,
          isApproved: data.isApproved,
        },
        include: {
          user: {
            select: {
              id: true,
              email: true,
              fullName: true,
              phone: true,
              isActive: true,
            },
          },
        },
      });
    });

    await recordAudit({
      actor: auth.user,
      action: "SUPPLIER_UPDATE",
      entity: "SupplierProfile",
      entityId: id,
      after: {
        email,
        companyName: data.companyName,
        isApproved: data.isApproved,
        isActive: data.isActive,
        passwordChanged: Boolean(passwordHash),
      },
      request: req,
    });

    return NextResponse.json({ supplier });
  } catch (error) {
    if (isUniqueViolation(error)) {
      return NextResponse.json(
        { error: "Bu e-posta adresi başka bir kullanıcıya ait." },
        { status: 409 }
      );
    }
    throw error;
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const existing = await prisma.supplierProfile.findUnique({
    where: { id },
    select: { id: true, userId: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id: existing.userId },
      data: { isActive: false },
    }),
    prisma.supplierProfile.update({
      where: { id },
      data: { isApproved: false },
    }),
  ]);

  return NextResponse.json({ ok: true });
}

/** Tedarikçi firma detayı: profil, teklifler, siparişler ve cari hareketler. */
export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;

  const supplier = await prisma.supplierProfile.findUnique({
    where: { id },
    include: {
      user: { select: { email: true, fullName: true, phone: true } },
      offers: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          inquiryId: true,
          purchasePrice: true,
          shippingDays: true,
          status: true,
          createdAt: true,
          inquiry: { select: { code: true, brand: true, partCode: true } },
        },
      },
      orders: {
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          id: true,
          orderNo: true,
          status: true,
          paymentStatus: true,
          purchasePrice: true,
          createdAt: true,
          inquiry: { select: { id: true, code: true, brand: true, partCode: true } },
        },
      },
      ledgerEntries: { orderBy: { createdAt: "desc" }, take: 100 },
    },
  });
  if (!supplier) {
    return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
  }

  // IBAN tam olarak döndürülmez.
  const { iban, ...rest } = supplier;
  return NextResponse.json({
    supplier: {
      ...rest,
      ibanMasked: iban ? `${iban.slice(0, 4)} •••• ${iban.slice(-4)}` : null,
    },
  });
}
