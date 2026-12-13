import crypto from "node:crypto";
import { publishChange } from "@/lib/events";
import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { recordAudit } from "@/lib/audit";
import { roundMoney } from "@/lib/money";
import { normalizePartCode } from "@/lib/vin";

const ALLOWED_ORDER_STATUSES = new Set([
  "PAID",
  "SUPPLIER_SHIPPED",
  "IN_TEST_LAB",
  "TEST_PASSED",
  "TEST_FAILED",
]);

const testLabSchema = z.object({
  serialNo: z.string().min(1, "Seri numarası zorunludur."),
  hologramSealCode: z.string().min(1, "Hologram mühür kodu zorunludur."),
  physicalCheckOk: z.boolean(),
  pinCheckOk: z.boolean(),
  canObdCheckOk: z.boolean(),
  result: z.enum(["PASS", "FAIL"]),
  notes: z.string().optional(),
});

/**
 * Testlerdeki basit Prisma mock'u `$transaction` içermez. Gerçek istemcide
 * tüm yazmalar Serializable transaction içinde çalışır.
 */
async function withTransaction<T>(
  fn: (tx: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  const client = prisma as unknown as { $transaction?: unknown };
  if (typeof client.$transaction === "function") {
    return prisma.$transaction((tx) => fn(tx), {
      isolationLevel: "Serializable",
    });
  }
  return fn(prisma as unknown as Prisma.TransactionClient);
}

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR", "TECHNICIAN"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = testLabSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz test lab verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      inquiry: true,
      supplier: true,
    },
  });

  if (!order) {
    return NextResponse.json({ error: "Sipariş bulunamadı." }, { status: 404 });
  }

  if (!ALLOWED_ORDER_STATUSES.has(order.status) || order.paymentStatus === "REFUNDED") {
    return NextResponse.json(
      { error: "Bu durumdaki sipariş için test lab sonucu girilemez." },
      { status: 409 }
    );
  }

  const isPass = parsed.data.result === "PASS";
  const orderStatus = isPass ? "TEST_PASSED" : "TEST_FAILED";
  const creditAmount = roundMoney(order.purchasePrice);

  let autoLearnedPart = false;

  const testRecord = await withTransaction(async (tx) => {
    const previous = await tx.testLabRecord.findUnique?.({
      where: { orderId: order.id },
      select: { result: true, certificateCode: true },
    });

    const certificateCode = isPass
      ? previous?.certificateCode || `CERT-${crypto.randomBytes(9).toString("hex").toUpperCase()}`
      : null;

    // Aynı sipariş için hakedişin idempotent olması: kayıt varsa tekrar verilmez.
    const existingCredit = await tx.supplierLedgerEntry.findFirst?.({
      where: { orderId: order.id, type: "CREDIT_EARNED" },
      select: { id: true, amount: true },
    });

    const record = await tx.testLabRecord.upsert({
      where: { orderId: order.id },
      update: {
        technicianId: auth.user.userId,
        serialNo: parsed.data.serialNo,
        hologramSealCode: parsed.data.hologramSealCode,
        physicalCheckOk: parsed.data.physicalCheckOk,
        pinCheckOk: parsed.data.pinCheckOk,
        canObdCheckOk: parsed.data.canObdCheckOk,
        result: parsed.data.result,
        notes: parsed.data.notes ?? null,
        certificateCode,
        testedAt: new Date(),
      },
      create: {
        orderId: order.id,
        technicianId: auth.user.userId,
        serialNo: parsed.data.serialNo,
        hologramSealCode: parsed.data.hologramSealCode,
        physicalCheckOk: parsed.data.physicalCheckOk,
        pinCheckOk: parsed.data.pinCheckOk,
        canObdCheckOk: parsed.data.canObdCheckOk,
        result: parsed.data.result,
        notes: parsed.data.notes ?? null,
        certificateCode,
      },
    });

    await tx.order.update({
      where: { id: order.id },
      data: { status: orderStatus },
    });

    await tx.inquiry.update({
      where: { id: order.inquiryId },
      data: { status: orderStatus },
    });

    if (isPass) {
      // Kendi stoğumuzdan satışta tedarikçi hakedişi yoktur.
      if (order.supplierId && !existingCredit) {
        await tx.supplierLedgerEntry.create({
          data: {
            supplierId: order.supplierId,
            orderId: order.id,
            type: "CREDIT_EARNED",
            amount: creditAmount,
            description: `${order.orderNo} Test Onaylı Hakediş`,
            status: "PENDING",
          },
        });

        await tx.supplierProfile.update({
          where: { id: order.supplierId },
          data: {
            balance: { increment: creditAmount },
            totalDelivered: { increment: 1 },
          },
        });
      }

      if (order.inquiry?.partCode) {
        const normalizedCode = normalizePartCode(order.inquiry.partCode);
        if (normalizedCode) {
          try {
            const existingPart = await tx.catalogPart?.findFirst({
              where: { normalizedCode },
            });

            if (!existingPart) {
              await tx.catalogPart?.create({
                data: {
                  oemCode: order.inquiry.partCode,
                  normalizedCode,
                  crossRefCodes: [normalizedCode],
                  category: order.inquiry.category,
                  brand: order.inquiry.brand || "Diğer",
                  model: "Test Onaylı Tedarik Arşivi",
                  manufacturer: "OEM / Test Onaylı",
                  referencePrice: order.customerPrice,
                  isFeatured: false,
                },
              });
              autoLearnedPart = true;
            }
          } catch {
            autoLearnedPart = false;
          }
        }
      }
    } else if (order.supplierId && order.supplier) {
      // PASS→FAIL: mevcut hakedişi silmek yerine ters kayıt (DEDUCTION_DEFECT) yaz.
      const existingReversal = existingCredit
        ? await tx.supplierLedgerEntry.findFirst?.({
            where: { orderId: order.id, type: "DEDUCTION_DEFECT" },
            select: { id: true },
          })
        : null;
      const shouldReverseCredit = Boolean(existingCredit && !existingReversal);
      const reversalAmount = existingCredit
        ? roundMoney(
            typeof (existingCredit as { amount?: number }).amount === "number"
              ? (existingCredit as { amount: number }).amount
              : creditAmount
          )
        : 0;

      if (shouldReverseCredit && reversalAmount > 0) {
        await tx.supplierLedgerEntry.create({
          data: {
            supplierId: order.supplierId,
            orderId: order.id,
            type: "DEDUCTION_DEFECT",
            amount: -reversalAmount,
            description: `${order.orderNo} Test Lab Başarısız — Hakediş İptali`,
            status: "SETTLED",
          },
        });
      }

      // FAIL→FAIL yeniden testinde kusur bir kez sayılır.
      if (previous?.result !== "FAIL") {
        const nextRating = Math.max(
          1,
          Number((order.supplier.rating - 0.2).toFixed(1))
        );

        await tx.supplierProfile.update({
          where: { id: order.supplierId },
          data:
            shouldReverseCredit && reversalAmount > 0
              ? {
                  defectCount: { increment: 1 },
                  rating: nextRating,
                  balance: { decrement: reversalAmount },
                  totalDelivered: { decrement: 1 },
                }
              : {
                  defectCount: { increment: 1 },
                  rating: nextRating,
                },
        });
      }
    }

    return record;
  });

  publishChange();
  await recordAudit({
    actor: auth.user,
    action: "ORDER_TEST_LAB",
    entity: "Order",
    entityId: order.id,
    after: {
      result: parsed.data.result,
      orderStatus,
      certificateCode: testRecord.certificateCode,
    },
    request: req,
  });
  return NextResponse.json({ testRecord, orderStatus, autoLearnedPart });
}
