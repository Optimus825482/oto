import { NextResponse } from "next/server";
import { type Prisma } from "@prisma/client";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";

const EXPENSE_CATEGORIES = [
  "OPERASYON",
  "KARGO",
  "KOMISYON",
  "TEST",
  "DIGER",
] as const;
const PAYMENT_METHODS = ["BANK", "CASH", "CARD"] as const;
const EXPENSE_STATUSES = ["PAID", "PENDING"] as const;

const MAX_AMOUNT = 10_000_000;

const updateExpenseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Gider başlığı en az 2 karakter olmalıdır.")
    .max(160, "Gider başlığı en fazla 160 karakter olabilir.")
    .optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional(),
  amount: z.coerce
    .number({ invalid_type_error: "Tutar sayı olmalıdır." })
    .finite("Tutar geçerli bir sayı olmalıdır.")
    .positive("Tutar 0'dan büyük olmalıdır.")
    .max(MAX_AMOUNT, "Tutar en fazla 10.000.000 ₺ olabilir.")
    .optional(),
  expenseDate: z.string().trim().min(1).optional(),
  description: z.string().trim().max(1000).nullish(),
  supplierId: z.string().trim().min(1).nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS).optional(),
  status: z.enum(EXPENSE_STATUSES).optional(),
  invoiceNo: z.string().trim().max(60).nullish(),
});

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

/** "YYYY-MM-DD" veya tam ISO değerini yerel saatte öğlen 12'ye sabitler. */
function parseDateInput(value: string): Date | null {
  const trimmed = value.trim();
  if (!trimmed) return null;

  const parts = DATE_ONLY.exec(trimmed);
  if (parts) {
    const year = Number(parts[1]);
    const month = Number(parts[2]) - 1;
    const day = Number(parts[3]);
    const date = new Date(year, month, day, 12, 0, 0, 0);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  const date = new Date(trimmed);
  return Number.isNaN(date.getTime()) ? null : date;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const existing = await prisma.expense.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Gider bulunamadı." }, { status: 404 });
  }

  const body = await req.json().catch(() => null);
  const parsed = updateExpenseSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz gider verisi.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const update: Prisma.ExpenseUncheckedUpdateInput = {};

  if (data.title !== undefined) update.title = data.title;
  if (data.category !== undefined) update.category = data.category;
  if (data.amount !== undefined) update.amount = roundMoney(data.amount);
  if (data.paymentMethod !== undefined) update.paymentMethod = data.paymentMethod;
  if (data.status !== undefined) update.status = data.status;
  if (data.description !== undefined) {
    update.description = data.description || null;
  }
  if (data.invoiceNo !== undefined) update.invoiceNo = data.invoiceNo || null;

  if (data.expenseDate !== undefined) {
    const expenseDate = parseDateInput(data.expenseDate);
    if (!expenseDate) {
      return NextResponse.json(
        { error: "Geçersiz gider tarihi." },
        { status: 400 }
      );
    }
    update.expenseDate = expenseDate;
  }

  if (data.supplierId !== undefined) {
    const supplierId = data.supplierId?.trim() || null;
    if (supplierId) {
      const supplier = await prisma.supplierProfile.findUnique({
        where: { id: supplierId },
        select: { id: true },
      });
      if (!supplier) {
        return NextResponse.json(
          { error: "Seçilen tedarikçi bulunamadı." },
          { status: 400 }
        );
      }
    }
    update.supplierId = supplierId;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json(
      { error: "Güncellenecek alan bulunamadı." },
      { status: 400 }
    );
  }

  const expense = await prisma.expense.update({ where: { id }, data: update });

  return NextResponse.json({
    expense: { ...expense, amount: roundMoney(expense.amount) },
  });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;
  const existing = await prisma.expense.findUnique({
    where: { id },
    select: { id: true },
  });
  if (!existing) {
    return NextResponse.json({ error: "Gider bulunamadı." }, { status: 404 });
  }

  await prisma.expense.delete({ where: { id } });

  return NextResponse.json({ ok: true });
}
