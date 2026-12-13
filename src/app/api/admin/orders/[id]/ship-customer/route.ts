import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  CargoProviderError,
  createReferenceCode,
  getCargoProvider,
  type CargoShipment,
} from "@/lib/adapters/cargo";
import { getCompanyInfo } from "@/lib/company";
import { notifyAsync } from "@/lib/adapters/notifications";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      testLabRecord: true,
      inquiry: true,
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }

  if (order.status === "SHIPPED_TO_CUSTOMER" && order.outboundTrackingNo) {
    return NextResponse.json(
      { error: `Bu sipariş zaten kargoya verildi (Takip No: ${order.outboundTrackingNo}).` },
      { status: 409 }
    );
  }

  if (order.status !== "TEST_PASSED" || order.paymentStatus === "REFUNDED") {
    return NextResponse.json(
      {
        error:
          "Yalnızca Test Lab onayı (PASS) tamamlanmış ve iptal edilmemiş siparişler kargolanabilir.",
      },
      { status: 409 }
    );
  }

  if (order.testLabRecord?.result !== "PASS") {
    return NextResponse.json(
      { error: "Test Lab onayı (PASS) olmadan müşteriye kargo çıkışı yapılamaz." },
      { status: 400 }
    );
  }

  const provider = await getCargoProvider();
  if (!provider.isSandbox && !order.deliveryAddress) {
    return NextResponse.json(
      { error: "Teslimat adresi olmayan sipariş kargo firmasına bildirilemez." },
      { status: 400 }
    );
  }

  const cargoRef = createReferenceCode("OUTBOUND_TO_CUSTOMER");
  const locked = await prisma.order.updateMany({
    where: { id: order.id, status: "TEST_PASSED", outboundCargoCode: null },
    data: { outboundCargoCode: cargoRef },
  });
  if (locked.count === 0) {
    return NextResponse.json(
      { error: "Bu sipariş için kargo çıkışı zaten başlatılmış veya tamamlanmış." },
      { status: 409 }
    );
  }

  const company = await getCompanyInfo();
  let cargoLabel: CargoShipment;
  try {
    cargoLabel = await provider.createShipment({
      direction: "OUTBOUND_TO_CUSTOMER",
      orderNo: order.orderNo,
      referenceCode: cargoRef,
      sender: {
        name: company.companyName,
        phone: company.companyPhone,
        address: company.companyAddress,
      },
      receiver: {
        name: order.inquiry.customerName || "Müşteri",
        phone: order.inquiry.customerPhone,
        address: order.deliveryAddress ?? "",
      },
    });
  } catch (err) {
    await prisma.order
      .updateMany({
        where: { id: order.id, status: "TEST_PASSED", outboundCargoCode: cargoRef },
        data: { outboundCargoCode: null },
      })
      .catch(() => undefined);
    if (err instanceof CargoProviderError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    throw err;
  }
  const returnDeadlineAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000);

  const updatedOrder = await prisma.order.update({
    where: { id: order.id },
    data: {
      outboundCargoCode: cargoLabel.cargoCode,
      outboundTrackingNo: cargoLabel.trackingNo,
      status: "SHIPPED_TO_CUSTOMER",
      returnDeadlineAt,
    },
  });

  await prisma.inquiry.update({
    where: { id: order.inquiryId },
    data: { status: "SHIPPED_TO_CUSTOMER" },
  });

  notifyAsync({
    channel: "SMS",
    recipient: order.inquiry.customerPhone,
    template: "CUSTOMER_SHIPPED",
    message: `Sayın Müşterimiz, ${order.orderNo} numaralı siparişiniz Test Lab onayından geçerek kargoya verilmiştir. Kargo Kodu: ${cargoLabel.cargoCode}, Takip No: ${cargoLabel.trackingNo}. 14 gün koşulsuz iade güvenceniz başlamıştır.`,
    relatedInquiryId: order.inquiryId,
  });

  publishChange();
  return NextResponse.json({
    order: updatedOrder,
    cargoLabel,
    isSandbox: cargoLabel.isSandbox,
    warning: cargoLabel.warning,
  });
}
