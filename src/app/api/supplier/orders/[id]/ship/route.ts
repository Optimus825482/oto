import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import {
  CargoProviderError,
  createReferenceCode,
  getCargoProvider,
  isSandboxTrackingNo,
  PACKAGING_STANDARD,
  type CargoLabelResult,
} from "@/lib/adapters/cargo";
import { getCompanyInfo } from "@/lib/company";
import { notifyAsync } from "@/lib/adapters/notifications";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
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

  const { id } = await context.params;

  const existing = await prisma.order.findUnique({
    where: { id },
    select: {
      id: true,
      orderNo: true,
      inquiryId: true,
      supplierId: true,
      status: true,
      inboundCargoCode: true,
      inboundTrackingNo: true,
      supplier: {
        select: {
          companyName: true,
          city: true,
          district: true,
          user: { select: { phone: true } },
        },
      },
    },
  });

  if (!existing) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }

  if (existing.supplierId !== supplierId) {
    return NextResponse.json(
      { error: "Bu siparişe erişim yetkiniz bulunmuyor." },
      { status: 403 }
    );
  }

  if (existing.status !== "PAID" && existing.status !== "SUPPLIER_SHIPPED") {
    return NextResponse.json(
      { error: "Bu sipariş merkeze sevk için uygun durumda değil." },
      { status: 400 }
    );
  }

  let cargoLabel: CargoLabelResult;
  if (existing.status === "SUPPLIER_SHIPPED" && existing.inboundCargoCode && existing.inboundTrackingNo) {
    // Gönderi daha önce açıldı: aynı kodu tekrar döndür (çift gönderi açılmaz).
    cargoLabel = {
      carrier: "Anlaşmalı Kargo",
      cargoCode: existing.inboundCargoCode,
      trackingNo: existing.inboundTrackingNo,
      direction: "INBOUND_TO_HUB",
      packagingStandard: PACKAGING_STANDARD.INBOUND_TO_HUB,
      isSandbox: isSandboxTrackingNo(existing.inboundTrackingNo),
      warning: null,
    };
  } else {
    const provider = await getCargoProvider();
    const hub = await getCompanyInfo();
    const supplierProfile = existing.supplier;
    try {
      cargoLabel = await provider.createShipment({
        direction: "INBOUND_TO_HUB",
        orderNo: existing.orderNo,
        // Ödeme anında üretilen sevk referansı varsa kargo anahtarı olarak kullanılır.
        referenceCode: existing.inboundCargoCode || createReferenceCode("INBOUND_TO_HUB"),
        sender: {
          name: supplierProfile?.companyName ?? "Tedarikçi",
          phone: supplierProfile?.user.phone ?? "",
          address: [supplierProfile?.district, supplierProfile?.city].filter(Boolean).join(" / "),
          city: supplierProfile?.city ?? null,
          district: supplierProfile?.district ?? null,
        },
        receiver: {
          name: hub.companyName,
          phone: hub.companyPhone,
          address: hub.companyAddress,
        },
      });
    } catch (err) {
      if (err instanceof CargoProviderError) {
        return NextResponse.json({ error: err.message }, { status: 502 });
      }
      throw err;
    }
  }

  const updatedOrder = await prisma.order.update({
    where: { id: existing.id },
    data: {
      status: "SUPPLIER_SHIPPED",
      inboundCargoCode: cargoLabel.cargoCode,
      inboundTrackingNo: cargoLabel.trackingNo,
    },
    select: {
      id: true,
      orderNo: true,
      purchasePrice: true,
      status: true,
      inboundCargoCode: true,
      inboundTrackingNo: true,
      createdAt: true,
    },
  });

  await prisma.inquiry.update({
    where: { id: existing.inquiryId },
    data: { status: "SUPPLIER_SHIPPED" },
  });

  notifyAsync({
    channel: "PANEL",
    recipient: "OPERATOR_HUB",
    template: "SUPPLIER_SHIPPED",
    message: `Sipariş ${existing.orderNo} tedarikçi tarafından test merkezine kargolandı (${cargoLabel.cargoCode}).`,
    relatedInquiryId: existing.inquiryId,
  });

  const order = {
    id: updatedOrder.id,
    orderNo: updatedOrder.orderNo,
    purchasePrice: updatedOrder.purchasePrice,
    status: updatedOrder.status,
    inboundCargoCode: updatedOrder.inboundCargoCode ?? null,
    inboundTrackingNo: updatedOrder.inboundTrackingNo ?? null,
    createdAt: updatedOrder.createdAt,
  };

  publishChange();
  return NextResponse.json({ order, cargoLabel });
}
