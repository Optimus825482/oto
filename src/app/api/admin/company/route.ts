import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCompanyAdminInfo } from "@/lib/company";

export const dynamic = "force-dynamic";

const schema = z.object({
  companyName: z.string().trim().min(2, "Firma adı zorunludur."),
  companyAddress: z.string().trim().min(5, "Adres zorunludur."),
  companyPhone: z.string().trim().min(7, "Telefon zorunludur."),
  companyEmail: z.union([z.literal(""), z.string().trim().email("Geçerli bir e-posta giriniz.")]),
  workingHours: z.string().trim(),
  // E-fatura satıcı bilgileri: gönderilmezse değişmez; boşken fatura kesilemez.
  companyLegalTitle: z.string().trim().max(250).optional(),
  companyTaxOffice: z.string().trim().max(120).optional(),
  companyTaxNumber: z
    .string()
    .transform((v) => v.replace(/\s/g, ""))
    .refine((v) => v === "" || /^\d{10,11}$/.test(v), "VKN 10, TCKN 11 haneli olmalıdır.")
    .optional(),
});

export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  return NextResponse.json({ company: await getCompanyAdminInfo() });
}

export async function PATCH(req: Request) {
  const auth = await requireRole(["ADMIN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message }, { status: 400 });
  }
  await prisma.systemSetting.upsert({
    where: { id: "default" },
    create: { id: "default", ...parsed.data },
    update: parsed.data,
  });
  return NextResponse.json({ company: parsed.data });
}
