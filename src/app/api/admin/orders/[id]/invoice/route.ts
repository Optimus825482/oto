import { publishChange } from "@/lib/events";
import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { getCompanyAdminInfo } from "@/lib/company";
import { getIntegrationSettings } from "@/lib/settings";
import {
  buildBuyer,
  EInvoiceConflictError,
  EInvoiceProviderError,
  einvoiceEnv,
  issueInvoiceInTransaction,
  resolveEInvoiceProvider,
  validateSeller,
} from "@/lib/adapters/einvoice";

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
      inquiry: { select: { customerName: true, customerPhone: true, customerEmail: true } },
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }
  if (order.invoiceNo) {
    return NextResponse.json(
      { error: `Bu siparişin faturası zaten kesilmiş: ${order.invoiceNo}` },
      { status: 409 }
    );
  }

  // Satıcı bilgisi Firma Bilgileri'nden gelir; eksikse fatura kesilmez.
  const sellerCheck = validateSeller(await getCompanyAdminInfo());
  if (!sellerCheck.ok) {
    return NextResponse.json(
      {
        error: `Firma Bilgileri eksik, e-fatura kesilemez: ${sellerCheck.missing.join(", ")}. Admin > Sistem > Firma Bilgileri ekranından tamamlayın.`,
        missing: sellerCheck.missing,
      },
      { status: 422 }
    );
  }

  const buyerCheck = buildBuyer({
    invoiceType: order.invoiceType,
    taxInfoJson: order.taxInfoJson,
    customerName: order.inquiry.customerName,
    customerPhone: order.inquiry.customerPhone,
    customerEmail: order.inquiry.customerEmail,
    deliveryAddress: order.deliveryAddress,
  });
  if (!buyerCheck.ok) {
    return NextResponse.json({ error: buyerCheck.error }, { status: 422 });
  }

  const env = einvoiceEnv(await getIntegrationSettings());
  const { provider, warning } = resolveEInvoiceProvider(env);

  try {
    const invoice = await prisma.$transaction(
      (tx) =>
        issueInvoiceInTransaction(tx, {
          orderId: order.id,
          orderNo: order.orderNo,
          invoiceType: order.invoiceType,
          totalAmount: order.customerPrice,
          seller: sellerCheck.seller,
          buyer: buyerCheck.buyer,
          provider,
          warning,
          env,
        }),
      { maxWait: 10_000, timeout: 30_000 }
    );
    publishChange();
    return NextResponse.json({ invoice });
  } catch (err) {
    if (err instanceof EInvoiceConflictError) {
      return NextResponse.json({ error: err.message }, { status: 409 });
    }
    if (err instanceof EInvoiceProviderError) {
      return NextResponse.json({ error: err.message }, { status: 502 });
    }
    console.error("[E-FATURA] kesim hatası:", err);
    return NextResponse.json({ error: "E-fatura kesilemedi." }, { status: 500 });
  }
}
