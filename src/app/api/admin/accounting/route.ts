import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { roundMoney } from "@/lib/money";

/**
 * Ön Muhasebe özeti.
 * Tedarikçi carileri (bakiye), son 50 cari hareket ve e-fatura durumu.
 * PII minimumda tutulur: adres / vergi no / IBAN döndürülmez.
 */
export async function GET() {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const [
    suppliers,
    ledger,
    pendingOrders,
    issuedOrders,
    payableAgg,
    paidPayoutCount,
  ] = await Promise.all([
    prisma.supplierProfile.findMany({
      where: { isApproved: true },
      orderBy: { companyName: "asc" },
      select: {
        id: true,
        companyName: true,
        city: true,
        isApproved: true,
        balance: true,
        totalDelivered: true,
        defectCount: true,
        user: { select: { email: true, phone: true } },
      },
    }),
    prisma.supplierLedgerEntry.findMany({
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        supplierId: true,
        type: true,
        amount: true,
        status: true,
        description: true,
        createdAt: true,
        supplier: { select: { companyName: true } },
      },
    }),
    prisma.order.findMany({
      where: { invoiceNo: null },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        orderNo: true,
        customerPrice: true,
        createdAt: true,
        inquiry: { select: { code: true } },
        supplier: { select: { companyName: true } },
      },
    }),
    prisma.order.findMany({
      where: { invoiceNo: { not: null } },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: {
        id: true,
        orderNo: true,
        invoiceNo: true,
        invoiceIsSandbox: true,
        invoiceIssuedAt: true,
        customerPrice: true,
        createdAt: true,
      },
    }),
    prisma.supplierProfile.aggregate({
      where: { isApproved: true },
      _sum: { balance: true },
    }),
    prisma.supplierLedgerEntry.count({
      where: { type: "PAYOUT_PAID", status: "SETTLED" },
    }),
  ]);

  return NextResponse.json({
    suppliers: suppliers.map((supplier) => ({
      ...supplier,
      balance: roundMoney(supplier.balance),
    })),
    ledger: ledger.map((entry) => ({
      ...entry,
      amount: roundMoney(entry.amount),
    })),
    invoices: {
      pending: pendingOrders.map((order) => ({
        id: order.id,
        orderNo: order.orderNo,
        customerPrice: roundMoney(order.customerPrice),
        createdAt: order.createdAt,
        inquiryCode: order.inquiry.code,
        supplierName: order.supplier?.companyName ?? "Merkez Stok",
      })),
      issued: issuedOrders.map((order) => ({
        id: order.id,
        orderNo: order.orderNo,
        invoiceNo: order.invoiceNo,
        isSandbox: order.invoiceIsSandbox,
        issuedAt: order.invoiceIssuedAt,
        customerPrice: roundMoney(order.customerPrice),
        createdAt: order.createdAt,
      })),
    },
    totals: {
      payableBalance: roundMoney(payableAgg._sum.balance ?? 0),
      pendingInvoiceCount: pendingOrders.length,
      paidPayoutCount,
    },
  });
}
