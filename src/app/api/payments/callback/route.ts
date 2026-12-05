import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getPaymentProvider } from "@/lib/adapters/payment";
import { completePayment } from "@/lib/checkout";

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
  const provider = getPaymentProvider();
  // Mod değiştiyse eski oturum geçersizdir (test ödemesi canlıda sayılmaz).
  if (payment.provider !== provider.name) return redirect(`${page}?odeme=basarisiz`);
  if (payment.status !== "PENDING") return redirect(page);

  try {
    const result = await provider.retrieve(
      token,
      { paymentId: payment.id, amount: payment.amount },
      String(form?.get("mockResult") ?? "")
    );
    if (result.status === "SUCCESS") {
      await completePayment(payment, result.paymentRef);
      return redirect(`${page}?odeme=basarili`);
    }
    if (result.status === "FAILURE") {
      await prisma.payment.update({ where: { id: payment.id }, data: { status: "FAILED" } });
      return redirect(`${page}?odeme=basarisiz`);
    }
    return redirect(`${page}?odeme=inceleniyor`);
  } catch (err) {
    console.error("Payment verification failed:", err);
    return redirect(`${page}?odeme=inceleniyor`);
  }
}
