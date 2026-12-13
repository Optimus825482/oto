import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";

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

  const profileRow = await prisma.supplierProfile.findUnique({
    where: { id: supplierId },
    select: {
      companyName: true,
      city: true,
      district: true,
      rating: true,
      totalDelivered: true,
      defectCount: true,
      balance: true,
      specialtyBrands: true,
      isApproved: true,
    },
  });

  if (!profileRow) {
    return NextResponse.json(
      { error: "Tedarikçi profili bulunamadı." },
      { status: 404 }
    );
  }

  const { skip, take } = getPagination(req);
  const entryRows = await prisma.supplierLedgerEntry.findMany({
    where: { supplierId },
    orderBy: { createdAt: "desc" },
    skip,
    take,
    select: {
      id: true,
      orderId: true,
      type: true,
      amount: true,
      description: true,
      status: true,
      createdAt: true,
    },
  });

  const profile = {
    companyName: profileRow.companyName,
    city: profileRow.city,
    district: profileRow.district ?? null,
    rating: profileRow.rating,
    totalDelivered: profileRow.totalDelivered,
    defectCount: profileRow.defectCount,
    balance: profileRow.balance,
    specialtyBrands: profileRow.specialtyBrands,
    isApproved: profileRow.isApproved,
  };

  const entries = entryRows.map((entry) => ({
    id: entry.id,
    orderId: entry.orderId ?? null,
    type: entry.type,
    amount: entry.amount,
    description: entry.description,
    status: entry.status,
    createdAt: entry.createdAt,
  }));

  const summary = await buildLedgerSummary(supplierId, profileRow.balance);

  return NextResponse.json({ profile, entries, summary });
}

/**
 * Ödeme özeti (sayfalamadan bağımsız, tüm hareketler üzerinden):
 *  - pendingTotal: merkezin henüz ödemediği hakediş (profil bakiyesi)
 *  - paidTotal: yapılan hakediş ödemeleri toplamı
 *  - earnedTotal / deductionTotal: toplam kazanç ve arızalı iade kesintileri
 */
async function buildLedgerSummary(supplierId: string, balance: number) {
  try {
    const groups = await prisma.supplierLedgerEntry.groupBy({
      by: ["type"],
      where: { supplierId },
      _sum: { amount: true },
      _count: { _all: true },
    });
    const sumOf = (type: string) =>
      Math.abs(groups.find((g) => g.type === type)?._sum.amount ?? 0);
    const countOf = (type: string) =>
      groups.find((g) => g.type === type)?._count._all ?? 0;
    return {
      pendingTotal: Math.max(0, balance),
      paidTotal: sumOf("PAYOUT_PAID"),
      payoutCount: countOf("PAYOUT_PAID"),
      earnedTotal: sumOf("CREDIT_EARNED"),
      deductionTotal: sumOf("DEDUCTION_DEFECT"),
    };
  } catch (err) {
    console.error("[supplier/ledger] özet hesaplanamadı:", err);
    return null;
  }
}
