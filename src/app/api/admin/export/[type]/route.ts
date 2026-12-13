import { NextResponse } from "next/server";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { csvResponse, toCsv, type CsvColumn } from "@/lib/csv";
import { INQUIRY_STATUS_LABELS } from "@/types/domain";

const MAX_ROWS = 20_000;
const EXPORT_TYPES = ["orders", "inquiries", "expenses", "supplier-payouts"] as const;
type ExportType = (typeof EXPORT_TYPES)[number];

const statusLabel = (s: string) => INQUIRY_STATUS_LABELS[s] ?? s;

function dateRange(searchParams: URLSearchParams) {
  const from = searchParams.get("from");
  const to = searchParams.get("to");
  const range: { gte?: Date; lt?: Date } = {};
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) range.gte = new Date(`${from}T00:00:00`);
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    const end = new Date(`${to}T00:00:00`);
    end.setDate(end.getDate() + 1);
    range.lt = end;
  }
  return range.gte || range.lt ? range : undefined;
}

export async function GET(
  req: Request,
  context: { params: Promise<{ type: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { type } = await context.params;
  if (!(EXPORT_TYPES as readonly string[]).includes(type)) {
    return NextResponse.json({ error: "Geçersiz dışa aktarım türü." }, { status: 404 });
  }
  const { searchParams } = new URL(req.url);
  const range = dateRange(searchParams);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${type}-${stamp}.csv`;

  switch (type as ExportType) {
    case "orders": {
      const rows = await prisma.order.findMany({
        where: range ? { createdAt: range } : undefined,
        orderBy: { createdAt: "desc" },
        take: MAX_ROWS,
        include: { inquiry: true, supplier: { select: { companyName: true } } },
      });
      type Row = (typeof rows)[number];
      const cols: CsvColumn<Row>[] = [
        { header: "Sipariş No", value: (o) => o.orderNo },
        { header: "Talep Kodu", value: (o) => o.inquiry.code },
        { header: "Tarih", value: (o) => o.createdAt },
        { header: "Müşteri", value: (o) => o.inquiry.customerName },
        { header: "Telefon", value: (o) => o.inquiry.customerPhone },
        { header: "E-posta", value: (o) => o.inquiry.customerEmail },
        { header: "Parça Kodu", value: (o) => o.inquiry.partCode },
        { header: "Tedarikçi", value: (o) => o.supplier?.companyName ?? "Kendi Stok" },
        { header: "Satış Fiyatı", value: (o) => o.customerPrice },
        { header: "Alış Fiyatı", value: (o) => o.purchasePrice },
        { header: "Kargo", value: (o) => o.shippingCost },
        { header: "Net Kâr", value: (o) => o.netProfit },
        { header: "Ödeme Durumu", value: (o) => o.paymentStatus },
        { header: "Sipariş Durumu", value: (o) => statusLabel(o.status) },
        { header: "Fatura No", value: (o) => o.invoiceNo },
        { header: "Fatura Tipi", value: (o) => o.invoiceType },
        { header: "Giden Takip No", value: (o) => o.outboundTrackingNo },
      ];
      return csvResponse(toCsv(rows, cols), filename);
    }
    case "inquiries": {
      const rows = await prisma.inquiry.findMany({
        where: range ? { createdAt: range } : undefined,
        orderBy: { createdAt: "desc" },
        take: MAX_ROWS,
      });
      type Row = (typeof rows)[number];
      const cols: CsvColumn<Row>[] = [
        { header: "Talep Kodu", value: (i) => i.code },
        { header: "Tarih", value: (i) => i.createdAt },
        { header: "Müşteri", value: (i) => i.customerName },
        { header: "Telefon", value: (i) => i.customerPhone },
        { header: "E-posta", value: (i) => i.customerEmail },
        { header: "Parça Kodu", value: (i) => i.partCode },
        { header: "Marka", value: (i) => i.brand },
        { header: "Şase (VIN)", value: (i) => i.vin },
        { header: "Kategori", value: (i) => i.category },
        { header: "Durum", value: (i) => statusLabel(i.status) },
        { header: "Müşteri Teklifi", value: (i) => i.customerOfferPrice },
        { header: "Not", value: (i) => i.note },
      ];
      return csvResponse(toCsv(rows, cols), filename);
    }
    case "expenses": {
      const rows = await prisma.expense.findMany({
        where: range ? { expenseDate: range } : undefined,
        orderBy: { expenseDate: "desc" },
        take: MAX_ROWS,
        include: { supplier: { select: { companyName: true } } },
      });
      type Row = (typeof rows)[number];
      const cols: CsvColumn<Row>[] = [
        { header: "Tarih", value: (e) => e.expenseDate },
        { header: "Başlık", value: (e) => e.title },
        { header: "Kategori", value: (e) => e.category },
        { header: "Tutar", value: (e) => e.amount },
        { header: "Ödeme Yöntemi", value: (e) => e.paymentMethod },
        { header: "Durum", value: (e) => e.status },
        { header: "Tedarikçi", value: (e) => e.supplier?.companyName },
        { header: "Fatura No", value: (e) => e.invoiceNo },
        { header: "Açıklama", value: (e) => e.description },
      ];
      return csvResponse(toCsv(rows, cols), filename);
    }
    case "supplier-payouts": {
      const rows = await prisma.supplierLedgerEntry.findMany({
        where: range ? { createdAt: range } : undefined,
        orderBy: { createdAt: "desc" },
        take: MAX_ROWS,
        include: {
          supplier: { select: { companyName: true, iban: true } },
          order: { select: { orderNo: true } },
        },
      });
      type Row = (typeof rows)[number];
      const cols: CsvColumn<Row>[] = [
        { header: "Tarih", value: (l) => l.createdAt },
        { header: "Tedarikçi", value: (l) => l.supplier.companyName },
        { header: "IBAN", value: (l) => l.supplier.iban },
        { header: "Sipariş No", value: (l) => l.order?.orderNo },
        { header: "Tür", value: (l) => l.type },
        { header: "Tutar", value: (l) => l.amount },
        { header: "Durum", value: (l) => l.status },
        { header: "Açıklama", value: (l) => l.description },
      ];
      return csvResponse(toCsv(rows, cols), filename);
    }
  }
}
