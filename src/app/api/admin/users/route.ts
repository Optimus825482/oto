import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole, hashPassword } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { STAFF_ROLES, generateTempPassword } from "@/lib/user-admin";

const createUserSchema = z.object({
  fullName: z.string().trim().min(2, "Ad soyad en az 2 karakter olmalıdır.").max(120),
  email: z.string().trim().toLowerCase().email("Geçerli bir e-posta giriniz.").max(160),
  phone: z.string().trim().max(30).nullish(),
  role: z.enum(STAFF_ROLES),
});

const USER_SELECT = {
  id: true,
  email: true,
  fullName: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
} as const;

export async function GET() {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const users = await prisma.user.findMany({
    where: { role: { in: [...STAFF_ROLES] } },
    orderBy: [{ role: "asc" }, { createdAt: "asc" }],
    select: USER_SELECT,
  });

  return NextResponse.json({ users, currentUserId: auth.user.userId });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => null);
  const parsed = createUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message || "Geçersiz kullanıcı verisi." },
      { status: 400 }
    );
  }
  const data = parsed.data;

  const existing = await prisma.user.findUnique({
    where: { email: data.email },
    select: { id: true },
  });
  if (existing) {
    return NextResponse.json(
      { error: "Bu e-posta ile kayıtlı bir kullanıcı zaten var." },
      { status: 409 }
    );
  }

  const tempPassword = generateTempPassword();
  const user = await prisma.user.create({
    data: {
      email: data.email,
      fullName: data.fullName,
      phone: data.phone || null,
      role: data.role,
      passwordHash: await hashPassword(tempPassword),
    },
    select: USER_SELECT,
  });

  // Geçici şifre yalnızca bu yanıtta bir kez döner.
  return NextResponse.json({ user, tempPassword }, { status: 201 });
}
