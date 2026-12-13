import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { findInquiryIdsByPhone, getVerifiedCustomer } from "@/lib/customer-account";

/** Müşterinin hesabı + doğrulanmış telefonuyla eşleşen talepleri/siparişleri. */
export async function GET() {
  const user = await getVerifiedCustomer();
  if (!user || !user.phone) {
    return NextResponse.json({ error: "Oturum açmanız gerekiyor." }, { status: 401 });
  }
  const ids = await findInquiryIdsByPhone(user.phone);
  const inquiries = ids.length
    ? await prisma.inquiry.findMany({
        where: { id: { in: ids } },
        orderBy: { createdAt: "desc" },
        take: 100,
        select: {
          code: true,
          status: true,
          partCode: true,
          brand: true,
          category: true,
          createdAt: true,
          customerOfferPrice: true,
          paymentToken: true,
          paymentExpiresAt: true,
          order: {
            select: { orderNo: true, status: true, paymentStatus: true, returnDeadlineAt: true },
          },
        },
      })
    : [];
  return NextResponse.json({
    user: { id: user.id, fullName: user.fullName, email: user.email, phone: user.phone },
    inquiries,
  });
}
