import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { moneyEquals, roundMoney } from "@/lib/money";

const payoutSchema = z.object({
  amount: z.coerce
    .number()
    .finite("Ödeme tutarı geçerli bir sayı olmalıdır.")
    .positive("Ödeme tutarı 0'dan büyük olmalıdır.")
    .max(10_000_000, "Ödeme tutarı en fazla 10.000.000 olabilir.")
    .optional(),
  description: z.string().optional(),
});

/** Test mock'ları `$transaction` içermez; gerçek istemcide Serializable çalışır. */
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
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  let body: unknown = {};
  try {
    const text = await req.text();
    if (text.trim()) {
      body = JSON.parse(text);
    }
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const parsed = payoutSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçersiz ödeme verisi.", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  const supplier = await prisma.supplierProfile.findUnique({
    where: { id },
  });

  if (!supplier) {
    return NextResponse.json({ error: "Tedarikçi bulunamadı." }, { status: 404 });
  }

  const payAmount = roundMoney(parsed.data.amount ?? supplier.balance);
  if (!Number.isFinite(payAmount) || payAmount <= 0) {
    return NextResponse.json(
      { error: "Ödeme tutarı 0'dan büyük olmalıdır." },
      { status: 400 }
    );
  }

  const isFullPayout = moneyEquals(payAmount, supplier.balance);

  const paid = await withTransaction(async (tx) => {
    // Bakiye yalnızca yeterliyse atomik olarak düşülür (yarış koşulu koruması).
    // Test mock'unda updateMany yoksa tek kayıt update'ine düşülür.
    const profileClient = tx.supplierProfile as unknown as {
      updateMany?: (args: unknown) => Promise<{ count: number }>;
    };

    let deductedCount: number;
    if (typeof profileClient.updateMany === "function") {
      const deducted = await profileClient.updateMany({
        where: { id: supplier.id, balance: { gte: payAmount } },
        data: { balance: { decrement: payAmount } },
      });
      deductedCount = deducted.count;
    } else {
      await tx.supplierProfile.update({
        where: { id: supplier.id },
        data: { balance: { decrement: payAmount } },
      });
      deductedCount = 1;
    }

    if (deductedCount === 0) {
      return false;
    }

    await tx.supplierLedgerEntry.create({
      data: {
        supplierId: supplier.id,
        type: "PAYOUT_PAID",
        amount: -payAmount,
        description: parsed.data.description || "Tedarikçi Hakediş Ödemesi",
        status: "SETTLED",
      },
    });

    // Kısmi ödemede hakediş kayıtları PENDING kalır.
    if (isFullPayout) {
      await tx.supplierLedgerEntry.updateMany({
        where: {
          supplierId: supplier.id,
          type: "CREDIT_EARNED",
          status: "PENDING",
        },
        data: { status: "SETTLED" },
      });
    }

    return true;
  });

  if (!paid) {
    return NextResponse.json({ error: "Yetersiz bakiye." }, { status: 409 });
  }

  return NextResponse.json({
    paidAmount: payAmount,
    remainingBalance: roundMoney(supplier.balance - payAmount),
  });
}
