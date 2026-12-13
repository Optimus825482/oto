import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { maskContactInfo } from "@/lib/supplier-utils";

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
  const auth = await requireRole(["SUPPLIER"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const supplierId = auth.user.supplierId;
  if (!supplierId) {
    return NextResponse.json(
      { error: "Tedarikçi profili bulunamadı." },
      { status: 403 }
    );
  }

  const profile = await prisma.supplierProfile.findUnique({
    where: { id: supplierId },
    select: { isApproved: true, specialtyBrands: true },
  });
  if (!profile || !profile.isApproved) {
    return NextResponse.json(
      { error: "Tedarikçi hesabınız onay bekliyor." },
      { status: 403 }
    );
  }

  const { skip, take } = getPagination(req);
  const inquiries = await prisma.inquiry.findMany({
    where: {
      status: { in: ["BROADCASTED", "QUOTES_RECEIVED"] },
    },
    orderBy: { createdAt: "desc" },
    skip,
    take,
    select: {
      id: true,
      code: true,
      partCode: true,
      vin: true,
      decodedVehicleJson: true,
      category: true,
      brand: true,
      note: true,
      status: true,
      broadcastedAt: true,
      createdAt: true,
      photoUrls: true,
      offers: {
        where: { supplierId },
        select: {
          id: true,
          inquiryId: true,
          supplierId: true,
          purchasePrice: true,
          shippingDays: true,
          conditionNote: true,
          photoUrl: true,
          photoUrls: true,
          status: true,
          createdAt: true,
          updatedAt: true,
        },
      },
    },
  });

  const brandSet = new Set(
    (profile.specialtyBrands ?? []).map((b) => b.trim().toLocaleLowerCase("tr-TR"))
  );
  const rfqs = inquiries
    .map((inq) => ({
      id: inq.id,
      code: inq.code,
      partCode: inq.partCode ?? null,
      vin: inq.vin ?? null,
      decodedVehicleJson: inq.decodedVehicleJson ?? null,
      category: inq.category,
      brand: inq.brand ?? null,
      // Müşteri notundaki telefon/e-posta benzeri kalıplar tedarikçiye gitmez.
      note: maskContactInfo(inq.note),
      status: inq.status,
      broadcastedAt: inq.broadcastedAt ?? null,
      createdAt: inq.createdAt,
      photoUrls: inq.photoUrls,
      myOffer: inq.offers?.[0] ?? null,
    }))
    .sort((a, b) => {
      if (brandSet.size === 0) return 0;
      const aMatch = a.brand ? brandSet.has(a.brand.trim().toLocaleLowerCase("tr-TR")) : false;
      const bMatch = b.brand ? brandSet.has(b.brand.trim().toLocaleLowerCase("tr-TR")) : false;
      if (aMatch === bMatch) return 0;
      return aMatch ? -1 : 1;
    });

  return NextResponse.json({ rfqs });
}
