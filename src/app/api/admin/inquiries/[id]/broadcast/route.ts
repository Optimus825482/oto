import { publishChange } from "@/lib/events";
import type { NotificationChannel, Prisma } from "@prisma/client";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requireRole } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { notifyAsync } from "@/lib/adapters/notifications";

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

const BROADCAST_CHANNELS = ["SMS", "WHATSAPP", "PANEL"] as const;
const MAX_SUPPLIERS = 200;

const broadcastSchema = z.object({
  supplierIds: z
    .array(z.string().trim().min(1))
    .max(MAX_SUPPLIERS, `En fazla ${MAX_SUPPLIERS} tedarikçi seçilebilir.`)
    .optional(),
  channels: z
    .array(
      z.enum(BROADCAST_CHANNELS, {
        message: "Geçersiz kanal. SMS, WHATSAPP veya PANEL olmalıdır.",
      })
    )
    .min(1, "En az bir kanal seçilmelidir.")
    .max(BROADCAST_CHANNELS.length)
    .optional(),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireRole(["ADMIN", "OPERATOR"]);
  if ("error" in auth) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  const { id } = await context.params;

  // Gövdesiz çağrı eski istemciler için geriye dönük uyumludur:
  // marka eşleşen tedarikçiler + yalnızca WhatsApp.
  let body: unknown = {};
  let legacyCall = false;
  try {
    body = await req.json();
  } catch {
    legacyCall = true;
  }

  const parsed = broadcastSchema.safeParse(body ?? {});
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: parsed.error.issues[0]?.message || "Geçersiz yayın verisi.",
        details: parsed.error.flatten(),
      },
      { status: 400 }
    );
  }

  const requestedSupplierIds = parsed.data.supplierIds;
  if (requestedSupplierIds && requestedSupplierIds.length === 0) {
    return NextResponse.json(
      { error: "En az bir tedarikçi seçmelisiniz." },
      { status: 400 }
    );
  }

  const channels: NotificationChannel[] = Array.from(
    new Set(parsed.data.channels ?? ["WHATSAPP"])
  );

  const inquiry = await prisma.inquiry.findUnique({
    where: { id },
    include: { order: true },
  });
  if (!inquiry) {
    return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
  }

  if (inquiry.order) {
    return NextResponse.json(
      { error: "Siparişe dönüşmüş talep yeniden yayınlanamaz." },
      { status: 409 }
    );
  }

  const republishable =
    !inquiry.status ||
    inquiry.status === "NEW" ||
    inquiry.status === "QUOTES_RECEIVED" ||
    inquiry.status === "BROADCASTED";

  if (!republishable) {
    return NextResponse.json(
      {
        error:
          "Talep yalnızca yeni, yayınlanmış veya teklif alınmış durumdayken yeniden yayınlanabilir.",
      },
      { status: 409 }
    );
  }

  const approvedSuppliers = await prisma.supplierProfile.findMany({
    where: {
      isApproved: true,
      ...(requestedSupplierIds && requestedSupplierIds.length > 0
        ? { id: { in: requestedSupplierIds } }
        : {}),
    },
    include: { user: { select: { phone: true } } },
    take: MAX_SUPPLIERS,
  });

  // Seçili tedarikçi istendiyse yalnızca onaylı olanlar hedeflenir.
  const selectedSuppliers =
    requestedSupplierIds && requestedSupplierIds.length > 0
      ? approvedSuppliers.filter((s) => requestedSupplierIds.includes(s.id))
      : approvedSuppliers;

  // Gövdesiz eski çağrıda marka eşleşmesi korunur (eski davranış).
  const brandLower = inquiry.brand?.trim().toLowerCase();
  const brandMatched = brandLower
    ? selectedSuppliers.filter((s) =>
        s.specialtyBrands.some(
          (b) =>
            b.toLowerCase().includes(brandLower) ||
            brandLower.includes(b.toLowerCase())
        )
      )
    : [];

  const targetSuppliers =
    legacyCall && brandMatched.length > 0 ? brandMatched : selectedSuppliers;

  if (targetSuppliers.length === 0) {
    return NextResponse.json(
      { error: "Yayınlanacak uygun tedarikçi bulunamadı." },
      { status: 400 }
    );
  }

  const updatedInquiry = await withTransaction((tx) =>
    tx.inquiry.update({
      where: { id },
      data: {
        status: "BROADCASTED",
        broadcastedAt: new Date(),
      },
    })
  );

  const partLabel = inquiry.partCode || inquiry.category;
  const brandLabel = inquiry.brand || "Belirtilmemiş";
  const message = `Yeni Talep ${inquiry.code}: ${brandLabel} ${partLabel}. Elinizde varsa fiyat verin.`;

  // Tedarikçi × kanal bildirimleri paralel; notifyAsync yanıtı bloklamaz.
  await Promise.all(
    targetSuppliers.flatMap((supplier) =>
      channels.map((channel) =>
        notifyAsync({
          channel,
          recipient: supplier.user?.phone || supplier.companyName,
          template: "RFQ_BROADCAST",
          message,
          relatedInquiryId: inquiry.id,
        })
      )
    )
  );

  publishChange();
  return NextResponse.json({
    inquiry: updatedInquiry,
    notifiedSupplierCount: targetSuppliers.length,
    supplierCount: targetSuppliers.length,
    channels,
  });
}
