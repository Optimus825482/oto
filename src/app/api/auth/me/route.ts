import { NextResponse } from "next/server";
import { ALL_ROLES, requireRole } from "@/lib/auth";

export async function GET() {
  // DB doğrulaması: pasif kullanıcı veya iptal edilmiş (tokenVersion) oturum "giriş yapılmamış" sayılır.
  const auth = await requireRole(ALL_ROLES);
  return NextResponse.json({ user: "error" in auth ? null : auth.user });
}
