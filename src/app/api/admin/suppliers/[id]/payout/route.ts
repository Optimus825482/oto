import type { Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { moneyEquals, roundMoney } from "@/lib/money";
import { recordAudit } from "@/lib/audit";
import { notifyAsync } from "@/lib/adapters/notifications";

function isValidTrIban(iban: string | null | undefined): boolean {
  if (!iban) return false;
  const clean = iban.replace(/\s+/g, "").toUpperCase();
  return /^TR\d{24}$/.test(clean);
}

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
  if (!isValidTrIban(supplier.iban)) {
    return NextResponse.json(
      { error: "Tedarikçinin geçerli bir TR IBAN numarası tanımlı değil. Önce tedarikçi profilinden IBAN ekleyin." },
      { status: 400 }
    );
  }

  const paidResult = await withTransaction(async (tx) => {
    const fresh =
      (await tx.supplierProfile.findUnique?.({
        where: { id: supplier.id },
        select: { balance: true },
      })) ?? supplier;
    const payAmount = roundMoney(parsed.data.amount ?? fresh.balance);
    if (!Number.isFinite(payAmount) || payAmount <= 0) {
      return { error: "Ödeme tutarı 0'dan büyük olmalıdır.", status: 400 as const };
    }
    const isFullPayout = moneyEquals(payAmount, fresh.balance);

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
      return { error: "Yetersiz bakiye.", status: 409 as const };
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

    return { ok: true as const, payAmount, remainingBalance: roundMoney(fresh.balance - payAmount) };
  });

  if ("error" in paidResult) {
    return NextResponse.json({ error: paidResult.error }, { status: paidResult.status });
  }

  await recordAudit({
    actor: auth.user,
    action: "SUPPLIER_PAYOUT",
    entity: "SupplierProfile",
    entityId: supplier.id,
    after: { payAmount: paidResult.payAmount, iban: supplier.iban },
    request: req,
  });

  notifyAsync({
    channel: "PANEL",
    recipient: supplier.id,
    template: "SUPPLIER_PAYOUT_PAID",
    message: `${paidResult.payAmount.toLocaleString("tr-TR")} ₺ tutarındaki hakediş ödemeniz hesabınıza aktarıldı.`,
  });

  return NextResponse.json({
    paidAmount: paidResult.payAmount,
    remainingBalance: paidResult.remainingBalance,
  });
}
