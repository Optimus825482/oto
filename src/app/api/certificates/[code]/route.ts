import { NextResponse } from "next/server";
import QRCode from "qrcode";
import { prisma } from "@/lib/db";
import { getTrustedClientIp } from "@/lib/client-ip";
import { isRateLimited, registerRateLimitHit } from "@/lib/rate-limit";

const CERT_IP_LIMIT = { max: 30, windowMs: 15 * 60 * 1000 };

function maskVin(vin: string | null): string | null {
  if (!vin) return null;
  const trimmed = vin.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 7) return "****";
  return `${trimmed.slice(0, 3)}${"*".repeat(Math.max(4, trimmed.length - 7))}${trimmed.slice(-4)}`;
}

function maskInvoiceNo(invoiceNo: string | null): string | null {
  if (!invoiceNo) return null;
  const trimmed = invoiceNo.trim();
  if (!trimmed) return null;
  if (trimmed.length <= 4) return "****";
  return `****${trimmed.slice(-4)}`;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ code: string }> }
) {
  const ipKey = `cert-ip:${getTrustedClientIp(req)}`;
  if (await isRateLimited(ipKey, CERT_IP_LIMIT)) {
    return NextResponse.json(
      { error: "Çok fazla sertifika sorgusu yaptınız. Lütfen biraz sonra tekrar deneyin." },
      { status: 429 }
    );
  }
  await registerRateLimitHit(ipKey, CERT_IP_LIMIT);

  const { code } = await context.params;
  if (!code || !code.trim()) {
    return NextResponse.json(
      { error: "Sertifika kodu geçersiz." },
      { status: 400 }
    );
  }

  const record = await prisma.testLabRecord.findUnique({
    where: { certificateCode: code.trim() },
    select: {
      serialNo: true,
      physicalCheckOk: true,
      pinCheckOk: true,
      canObdCheckOk: true,
      result: true,
      testedAt: true,
      notes: true,
      certificateCode: true,
      order: {
        select: {
          orderNo: true,
          invoiceNo: true,
          returnDeadlineAt: true,
          inquiry: {
            select: {
              partCode: true,
              brand: true,
              vin: true,
            },
          },
        },
      },
    },
  });

  if (!record || record.result !== "PASS") {
    return NextResponse.json(
      { error: "Geçerli test sertifikası bulunamadı." },
      { status: 404 }
    );
  }

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  const certUrl = `${baseUrl}/sertifika/${record.certificateCode}`;
  const qrDataUrl = await QRCode.toDataURL(certUrl, {
    width: 220,
    margin: 1,
  });

  return NextResponse.json({
    certificate: {
      serialNo: record.serialNo,
      physicalCheckOk: record.physicalCheckOk,
      pinCheckOk: record.pinCheckOk,
      canObdCheckOk: record.canObdCheckOk,
      testedAt: record.testedAt,
      notes: record.notes,
      certificateCode: record.certificateCode,
      qrDataUrl,
      orderNo: record.order.orderNo,
      partCode: record.order.inquiry.partCode,
      brand: record.order.inquiry.brand,
      vin: maskVin(record.order.inquiry.vin),
      invoiceNo: maskInvoiceNo(record.order.invoiceNo),
      returnDeadlineAt: record.order.returnDeadlineAt,
    },
  });
}
