import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { hashPassword, requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { notifyAsync } from "@/lib/adapters/notifications";

export const dynamic = "force-dynamic";

const patchApplicationSchema = z.object({
  id: z.string().min(1, "Başvuru ID zorunludur."),
  status: z.enum(["APPROVED", "REJECTED", "PENDING"]),
});

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const applications = await prisma.supplierApplication.findMany({
    orderBy: { createdAt: "desc" },
  });

  return NextResponse.json({ applications });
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

  const parsed = patchApplicationSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz başvuru güncelleme verisi.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const { id, status } = parsed.data;

  const existing = await prisma.supplierApplication.findUnique({ where: { id } });
  if (!existing) {
    return NextResponse.json({ error: "Tedarikçi başvurusu bulunamadı." }, { status: 404 });
  }

  let createdAccountEmail: string | null = null;
  if (status === "APPROVED" && existing.email) {
    const email = existing.email.trim().toLowerCase();
    const existingUser = await prisma.user.findUnique?.({
      where: { email },
      select: { id: true },
    });
    if (!existingUser) {
      const tempPassword = crypto.randomBytes(12).toString("base64url");
      const passwordHash = await hashPassword(tempPassword);
      const runTx = async () => {
        if (typeof prisma.$transaction === "function") {
          await prisma.$transaction(async (tx) => {
            await tx.supplierApplication.update({ where: { id }, data: { status } });
            const user = await tx.user.create({
              data: {
                email,
                fullName: existing.contactName,
                phone: existing.phone,
                passwordHash,
                role: "SUPPLIER",
                isActive: true,
              },
            });
            await tx.supplierProfile.create({
              data: {
                userId: user.id,
                companyName: existing.companyName,
                city: existing.city,
                district: existing.district ?? null,
                specialtyBrands: existing.specialtyBrands ?? [],
                isApproved: true,
              },
            });
          });
        } else {
          await prisma.supplierApplication.update({ where: { id }, data: { status } });
        }
      };
      await runTx();
      createdAccountEmail = email;
    } else {
      await prisma.supplierApplication.update({ where: { id }, data: { status } });
    }
  } else {
    await prisma.supplierApplication.update({
      where: { id },
      data: { status },
    });
  }

  await recordAudit({
    actor: auth.user,
    action: "SUPPLIER_APPLICATION_STATUS",
    entity: "SupplierApplication",
    entityId: id,
    before: { status: existing.status },
    after: { status, createdAccountEmail },
    request: req,
  });

  if (status === "APPROVED" || status === "REJECTED") {
    notifyAsync({
      channel: "SMS",
      recipient: existing.phone,
      template:
        status === "APPROVED"
          ? "SUPPLIER_APPLICATION_APPROVED"
          : "SUPPLIER_APPLICATION_REJECTED",
      message:
        status === "APPROVED"
          ? `Sayın ${existing.contactName}, ${existing.companyName} tedarikçi başvurunuz onaylandı.${
              createdAccountEmail
                ? ` ${createdAccountEmail} adresinizle "Şifremi Unuttum" üzerinden şifrenizi belirleyerek giriş yapabilirsiniz.`
                : ""
            }`
          : `Sayın ${existing.contactName}, ${existing.companyName} tedarikçi başvurunuz şu aşamada onaylanamadı.`,
    });
  }

  return NextResponse.json({ ok: true, createdAccountEmail });
}
