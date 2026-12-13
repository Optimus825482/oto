import { NextResponse } from "next/server";
import { PaymentTxnStatus } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPaymentProvider } from "@/lib/adapters/payment";
import { settlePendingPayment } from "@/lib/checkout";

/** 303: iyzico'dan gelen POST sonrası tarayıcı sayfayı GET ile açar. */
const redirect = (location: string) =>
  new NextResponse(null, { status: 303, headers: { Location: location } });

export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("token") ?? "");
  const payment = token
    ? await prisma.payment.findUnique({ where: { token }, include: { inquiry: true } })
    : null;
  if (!payment?.inquiry.paymentToken) return redirect("/");

  const page = `/teklif/${payment.inquiry.paymentToken}`;
  let provider: ReturnType<typeof getPaymentProvider>;
  try {
    provider = getPaymentProvider();
  } catch (err) {
    console.error("Payment provider unavailable:", err);
    return redirect(`${page}?odeme=inceleniyor`);
  }
  // Mod değiştiyse eski oturum geçersizdir (test ödemesi canlıda sayılmaz).
  if (payment.provider !== provider.name) return redirect(`${page}?odeme=basarisiz`);
  // Webhook veya cron daha önce sonuçlandırmış olabilir: no-op.
  if (payment.status === PaymentTxnStatus.SUCCESS) return redirect(`${page}?odeme=basarili`);
  if (payment.status !== PaymentTxnStatus.PENDING) return redirect(page);

  // mockResult yalnızca mock sağlayıcıda ve production dışında dikkate alınır.
  const mockResult =
    provider.name === "mock" && process.env.NODE_ENV !== "production"
      ? String(form?.get("mockResult") ?? "")
      : undefined;

  try {
    const outcome = await settlePendingPayment(payment, provider, {
      onFailure: "FAILED",
      mockResult,
    });
    if (outcome === "SUCCESS") return redirect(`${page}?odeme=basarili`);
    if (outcome === "FAILED") return redirect(`${page}?odeme=basarisiz`);
    return redirect(`${page}?odeme=inceleniyor`);
  } catch (err) {
    console.error("Payment verification failed:", err);
    return redirect(`${page}?odeme=inceleniyor`);
  }
}
