import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  STAFF_ROLES,
  generateTempPassword,
  wouldRemoveLastAdmin,
} from "@/lib/user-admin";

const patchSchema = z
  .object({
    fullName: z.string().trim().min(2).max(120).optional(),
    phone: z.string().trim().max(30).nullish(),
    role: z.enum(STAFF_ROLES).optional(),
    isActive: z.boolean().optional(),
    resetPassword: z.literal(true).optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Güncellenecek alan belirtilmedi.");

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
} as const;

const LAST_ADMIN_ERROR =
  "Sistemde en az bir aktif yönetici (ADMIN) kalmalıdır. Önce başka bir yönetici atayın.";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;

  const body = await req.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz veri." },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, isActive: true },
  });
  if (!target || !(STAFF_ROLES as readonly string[]).includes(target.role)) {
    return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
  }

  if (id === auth.user.userId && data.isActive === false) {
    return NextResponse.json(
      { error: "Kendi hesabınızı pasifleştiremezsiniz." },
      { status: 409 }
    );
  }

  if (data.role !== undefined || data.isActive !== undefined) {
    const otherActiveAdmins = await prisma.user.count({
      where: { role: "ADMIN", isActive: true, id: { not: id } },
    });
    if (
      wouldRemoveLastAdmin({
        target,
        next: { role: data.role, isActive: data.isActive },
        otherActiveAdmins,
      })
    ) {
      return NextResponse.json({ error: LAST_ADMIN_ERROR }, { status: 409 });
    }
  }

  let tempPassword: string | undefined;
  const update: Record<string, unknown> = {};
  if (data.fullName !== undefined) update.fullName = data.fullName;
  if (data.phone !== undefined) update.phone = data.phone || null;
  if (data.role !== undefined) update.role = data.role;
  if (data.isActive !== undefined) update.isActive = data.isActive;
  if (data.resetPassword) {
    tempPassword = generateTempPassword();
    update.passwordHash = await hashPassword(tempPassword);
  }
  // Şifre sıfırlama veya rol değişikliği mevcut oturumları sonlandırır.
  if (data.resetPassword || (data.role !== undefined && data.role !== target.role)) {
    update.tokenVersion = { increment: 1 };
  }

  const user = await prisma.user.update({
    where: { id },
    data: update,
    select: USER_SELECT,
  });

  return NextResponse.json({ user, ...(tempPassword ? { tempPassword } : {}) });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const { id } = await context.params;

  if (id === auth.user.userId) {
    return NextResponse.json(
      { error: "Kendi hesabınızı silemezsiniz." },
      { status: 409 }
    );
  }

  const target = await prisma.user.findUnique({
    where: { id },
    select: { id: true, role: true, isActive: true },
  });
  if (!target || !(STAFF_ROLES as readonly string[]).includes(target.role)) {
    return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
  }

  const otherActiveAdmins = await prisma.user.count({
    where: { role: "ADMIN", isActive: true, id: { not: id } },
  });
  if (wouldRemoveLastAdmin({ target, next: "delete", otherActiveAdmins })) {
    return NextResponse.json({ error: LAST_ADMIN_ERROR }, { status: 409 });
  }

  try {
    await prisma.user.delete({ where: { id } });
  } catch {
    return NextResponse.json(
      {
        error:
          "Kullanıcının bağlı kayıtları (ör. test kayıtları) var; silmek yerine pasifleştirin.",
      },
      { status: 409 }
    );
  }
  return NextResponse.json({ ok: true });
}
