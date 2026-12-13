import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, verifyPassword, type SessionPayload } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { auditDiff, recordAudit } from "@/lib/audit";
import { isValidTrIban, normalizeIban } from "@/lib/supplier-utils";

const PROFILE_SELECT = {
  companyName: true,
  city: true,
  district: true,
  taxNumber: true,
  iban: true,
  specialtyBrands: true,
  isApproved: true,
} as const;

const patchSchema = z.object({
  companyName: z.string().trim().min(2, "Firma adı en az 2 karakter olmalıdır.").max(120).optional(),
  city: z.string().trim().min(2, "Şehir zorunludur.").max(60).optional(),
  district: z.string().trim().max(60).optional().or(z.literal("")).nullable(),
  specialtyBrands: z
    .array(z.string().trim().max(40))
    .max(30, "En fazla 30 marka seçebilirsiniz.")
    .transform((items) => Array.from(new Set(items.filter(Boolean))))
    .optional(),
  iban: z
    .string()
    .trim()
    .optional()
    .or(z.literal(""))
    .nullable()
    .refine((v) => !v || isValidTrIban(v), {
      message: "Geçerli bir TR IBAN giriniz (TR + 24 hane).",
    }),
  /** IBAN değişikliğinde zorunlu: hesabı ele geçiren kişinin ödemeyi yönlendirmesini zorlaştırır. */
  currentPassword: z.string().optional(),
});

function maskIbanForAudit(p: { iban: string | null } & Record<string, unknown>) {
  return { ...p, iban: p.iban ? `${p.iban.slice(0, 4)}…${p.iban.slice(-4)}` : null };
}

type SupplierContext =
  | { response: NextResponse }
  | { user: SessionPayload; supplierId: string };

async function resolveSupplier(): Promise<SupplierContext> {
  const auth = await requireRole(["SUPPLIER"]);
  if ("error" in auth) {
    return { response: NextResponse.json({ error: auth.error }, { status: auth.status }) };
  }
  if (!auth.user.supplierId) {
    return {
      response: NextResponse.json({ error: "Tedarikçi profili bulunamadı." }, { status: 403 }),
    };
  }
  return { user: auth.user, supplierId: auth.user.supplierId };
}

export async function GET() {
  const ctx = await resolveSupplier();
  if ("response" in ctx) return ctx.response;

  const profile = await prisma.supplierProfile.findUnique({
    where: { id: ctx.supplierId },
    select: PROFILE_SELECT,
  });
  if (!profile) {
    return NextResponse.json({ error: "Tedarikçi profili bulunamadı." }, { status: 404 });
  }
  return NextResponse.json({ profile });
}

export async function PATCH(req: Request) {
  const ctx = await resolveSupplier();
  if ("response" in ctx) return ctx.response;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
  }
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Profil bilgileri geçersiz." },
      { status: 400 }
    );
  }

  const current = await prisma.supplierProfile.findUnique({
    where: { id: ctx.supplierId },
    select: PROFILE_SELECT,
  });
  if (!current) {
    return NextResponse.json({ error: "Tedarikçi profili bulunamadı." }, { status: 404 });
  }

  const { currentPassword, ...input } = parsed.data;
  const data: {
    companyName?: string;
    city?: string;
    district?: string | null;
    specialtyBrands?: string[];
    iban?: string | null;
  } = {};
  if (input.companyName !== undefined) data.companyName = input.companyName;
  if (input.city !== undefined) data.city = input.city;
  if (input.district !== undefined) data.district = input.district || null;
  if (input.specialtyBrands !== undefined) data.specialtyBrands = input.specialtyBrands;
  if (input.iban !== undefined) {
    const nextIban = input.iban ? normalizeIban(input.iban) : null;
    if (nextIban !== (current.iban ? normalizeIban(current.iban) : null)) {
      const user = await prisma.user.findUnique({
        where: { id: ctx.user.userId },
        select: { passwordHash: true },
      });
      if (!currentPassword || !user || !(await verifyPassword(currentPassword, user.passwordHash))) {
        return NextResponse.json(
          { error: "IBAN değişikliği için mevcut şifrenizi doğru giriniz." },
          { status: 403 }
        );
      }
      data.iban = nextIban;
    }
  }

  if (Object.keys(data).length === 0) {
    return NextResponse.json({ profile: current });
  }

  const profile = await prisma.supplierProfile.update({
    where: { id: ctx.supplierId },
    data,
    select: PROFILE_SELECT,
  });

  await recordAudit({
    actor: { userId: ctx.user.userId, email: ctx.user.email, role: ctx.user.role },
    action: "SUPPLIER_PROFILE_UPDATE",
    entity: "SupplierProfile",
    entityId: ctx.supplierId,
    ...auditDiff(maskIbanForAudit(current), maskIbanForAudit(profile)),
    request: req,
  });

  return NextResponse.json({ profile });
}
