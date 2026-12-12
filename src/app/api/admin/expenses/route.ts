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

const createExpenseSchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "Gider başlığı en az 2 karakter olmalıdır.")
    .max(160, "Gider başlığı en fazla 160 karakter olabilir."),
  category: z.enum(EXPENSE_CATEGORIES),
  amount: z.coerce
    .number({ invalid_type_error: "Tutar sayı olmalıdır." })
    .finite("Tutar geçerli bir sayı olmalıdır.")
    .positive("Tutar 0'dan büyük olmalıdır.")
    .max(MAX_AMOUNT, "Tutar en fazla 10.000.000 ₺ olabilir."),
  expenseDate: z.string().trim().min(1).optional(),
  description: z.string().trim().max(1000).nullish(),
  supplierId: z.string().trim().min(1).nullish(),
  paymentMethod: z.enum(PAYMENT_METHODS),
  status: z.enum(EXPENSE_STATUSES),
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

function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

function nextDayStart(date: Date): Date {
  const copy = startOfDay(date);
  copy.setDate(copy.getDate() + 1);
  return copy;
}

interface ExpenseRecord {
  id: string;
  title: string;
  category: string;
  amount: number;
  expenseDate: Date;
  description: string | null;
  supplierId: string | null;
  paymentMethod: string;
  status: string;
  invoiceNo: string | null;
  createdAt: Date;
  updatedAt: Date;
  supplier: { companyName: string } | null;
}

function serializeExpense(expense: ExpenseRecord) {
  return {
    id: expense.id,
    title: expense.title,
    category: expense.category,
    amount: roundMoney(expense.amount),
    expenseDate: expense.expenseDate,
    description: expense.description,
    supplierId: expense.supplierId,
    supplierName: expense.supplier?.companyName ?? null,
    paymentMethod: expense.paymentMethod,
    status: expense.status,
    invoiceNo: expense.invoiceNo,
    createdAt: expense.createdAt,
    updatedAt: expense.updatedAt,
  };
}

export async function GET(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { searchParams } = new URL(req.url);

  const q = searchParams.get("q")?.trim() || "";
  const category = searchParams.get("category")?.trim().toUpperCase() || "";
  const status = searchParams.get("status")?.trim().toUpperCase() || "";
  const from = parseDateInput(searchParams.get("from") ?? "");
  const to = parseDateInput(searchParams.get("to") ?? "");

  const rawPage = Number.parseInt(searchParams.get("page") || "1", 10);
  const page = Number.isFinite(rawPage) && rawPage > 0 ? rawPage : 1;

  const rawLimit = Number.parseInt(searchParams.get("limit") || "20", 10);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0 ? Math.min(rawLimit, 100) : 20;
  const skip = (page - 1) * limit;

  const where: Prisma.ExpenseWhereInput = {};

  if (q) {
    where.OR = [
      { title: { contains: q, mode: "insensitive" } },
      { description: { contains: q, mode: "insensitive" } },
      { invoiceNo: { contains: q, mode: "insensitive" } },
      { supplier: { companyName: { contains: q, mode: "insensitive" } } },
    ];
  }

  if (
    category &&
    category !== "ALL" &&
    (EXPENSE_CATEGORIES as readonly string[]).includes(category)
  ) {
    where.category = category;
  }

  if (
    status &&
    status !== "ALL" &&
    (EXPENSE_STATUSES as readonly string[]).includes(status)
  ) {
    where.status = status;
  }

  const dateFilter: Prisma.DateTimeFilter = {};
  if (from) dateFilter.gte = startOfDay(from);
  if (to) dateFilter.lt = nextDayStart(to);
  if (from || to) where.expenseDate = dateFilter;

  // KPI toplamları durum filtresinden bağımsızdır: "Ödenen / Bekleyen" dağılımı
  // her zaman görünür kalsın (arama, kategori ve tarih filtreleri uygulanır).
  const totalsWhere: Prisma.ExpenseWhereInput = { ...where };
  delete totalsWhere.status;

  const [items, total, grouped] = await Promise.all([
    prisma.expense.findMany({
      where,
      orderBy: [{ expenseDate: "desc" }, { createdAt: "desc" }],
      skip,
      take: limit,
      select: {
        id: true,
        title: true,
        category: true,
        amount: true,
        expenseDate: true,
        description: true,
        supplierId: true,
        paymentMethod: true,
        status: true,
        invoiceNo: true,
        createdAt: true,
        updatedAt: true,
        supplier: { select: { companyName: true } },
      },
    }),
    prisma.expense.count({ where }),
    prisma.expense.groupBy({
      by: ["status"],
      where: totalsWhere,
      _sum: { amount: true },
      _count: { _all: true },
    }),
  ]);

  let paid = 0;
  let pending = 0;
  let count = 0;
  for (const group of grouped) {
    count += group._count._all;
    if (group.status === "PAID") paid = group._sum.amount ?? 0;
    if (group.status === "PENDING") pending = group._sum.amount ?? 0;
  }

  return NextResponse.json({
    items: items.map(serializeExpense),
    total,
    page,
    totalPages: Math.max(1, Math.ceil(total / limit)),
    totals: {
      paid: roundMoney(paid),
      pending: roundMoney(pending),
      count,
    },
  });
}

export async function POST(req: Request) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const body = await req.json().catch(() => null);
  const parsed = createExpenseSchema.safeParse(body);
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

  const expenseDate = data.expenseDate
    ? parseDateInput(data.expenseDate)
    : new Date();
  if (!expenseDate) {
    return NextResponse.json(
      { error: "Geçersiz gider tarihi." },
      { status: 400 }
    );
  }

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

  const expense = await prisma.expense.create({
    data: {
      title: data.title,
      category: data.category,
      amount: roundMoney(data.amount),
      expenseDate,
      description: data.description || null,
      supplierId,
      paymentMethod: data.paymentMethod,
      status: data.status,
      invoiceNo: data.invoiceNo || null,
    },
    select: {
      id: true,
      title: true,
      category: true,
      amount: true,
      expenseDate: true,
      description: true,
      supplierId: true,
      paymentMethod: true,
      status: true,
      invoiceNo: true,
      createdAt: true,
      updatedAt: true,
      supplier: { select: { companyName: true } },
    },
  });

  return NextResponse.json({ expense: serializeExpense(expense) }, { status: 201 });
}
