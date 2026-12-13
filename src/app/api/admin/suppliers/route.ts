import { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

const patchSupplierSchema = z.object({
  supplierId: z.string().min(1, "Tedarikçi ID zorunludur."),
  isApproved: z.boolean(),
});

const createSupplierSchema = z.object({
  companyName: z.string().trim().min(2, "Firma adı en az 2 karakter olmalıdır."),
  contactName: z.string().trim().min(2, "Yetkili adı en az 2 karakter olmalıdır."),
  email: z.string().trim().email("Geçerli bir e-posta adresi giriniz."),
  password: z.string().min(8, "Şifre en az 8 karakter olmalıdır."),
  phone: z.string().trim().min(10, "Telefon en az 10 karakter olmalıdır."),
  city: z.string().trim().min(2, "Şehir en az 2 karakter olmalıdır."),
  district: z.string().trim().optional(),
  taxNumber: z.string().trim().optional(),
  iban: z.string().trim().optional(),
  isApproved: z.boolean().default(false),
});

function getPagination(req?: Request) {
  const { searchParams } = new URL(req?.url ?? "http://localhost");
  const page = Math.max(
    1,
    Number.parseInt(searchParams.get("page") ?? "", 10) || 1
  );
  const limit = Math.min(
    200,
    Math.max(1, Number.parseInt(searchParams.get("limit") ?? "", 10) || 100)
  );
  return { skip: (page - 1) * limit, take: limit };
}

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { skip, take } = getPagination(req);

  const suppliers = await prisma.supplierProfile.findMany({
    orderBy: { createdAt: "desc" },
    skip,
    take,
    include: {
      user: {
        select: {
          email: true,
          fullName: true,
          phone: true,
        },
      },
      _count: {
        select: {
          orders: true,
          offers: true,
        },
      },
    },
  });

  return NextResponse.json({ suppliers });
}

function emptyToNull(value: string | undefined): string | null {
  return value ? value : null;
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = createSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz tedarikçi verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const email = parsed.data.email.toLowerCase();

  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Bu e-posta adresi ile kayıtlı bir kullanıcı bulunuyor." },
      { status: 409 }
    );
  }

  const passwordHash = await hashPassword(parsed.data.password);

  try {
    const supplier = await prisma.$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          email,
          passwordHash,
          fullName: parsed.data.contactName,
          phone: parsed.data.phone,
          role: "SUPPLIER",
          isActive: true,
        },
      });

      return tx.supplierProfile.create({
        data: {
          userId: user.id,
          companyName: parsed.data.companyName,
          city: parsed.data.city,
          district: emptyToNull(parsed.data.district),
          taxNumber: emptyToNull(parsed.data.taxNumber),
          iban: emptyToNull(parsed.data.iban),
          isApproved: parsed.data.isApproved,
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

    return NextResponse.json({ supplier }, { status: 201 });
  } catch (error) {
    if (
      error instanceof Prisma.PrismaClientKnownRequestError &&
      error.code === "P2002"
    ) {
      return NextResponse.json(
        { error: "Bu e-posta adresi ile kayıtlı bir kullanıcı bulunuyor." },
        { status: 409 }
      );
    }
    throw error;
  }
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = patchSupplierSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz tedarikçi güncelleme verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const existing = await prisma.supplierProfile.findUnique({
    where: { id: parsed.data.supplierId },
  });
  if (!existing) {
    return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
  }

  const supplier = await prisma.supplierProfile.update({
    where: { id: parsed.data.supplierId },
    data: { isApproved: parsed.data.isApproved },
  });

  return NextResponse.json({ supplier });
}
