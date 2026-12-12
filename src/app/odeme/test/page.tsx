import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { getPaymentProvider } from "@/lib/adapters/payment";
import { formatTRY } from "@/types/domain";

export const dynamic = "force-dynamic";

const BUTTON =
  "w-full rounded-xl px-4 py-3 text-sm font-bold transition-transform duration-150 active:scale-[0.97] cursor-pointer";

/** iyzico anahtarları yokken ödeme sayfasının yerine geçen test ekranı. */
export default async function TestPaymentPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string }>;
}) {
  const { token } = await searchParams;
  if (getPaymentProvider().name !== "mock" || !token) notFound();
  const payment = await prisma.payment.findUnique({ where: { token } });
  if (!payment || payment.status !== "PENDING") notFound();

  return (
    <main className="obp-safe-top min-h-dvh flex items-center justify-center bg-slate-50 p-4">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-slate-200 bg-white p-6 text-center">
        <p className="text-xs font-bold uppercase text-orange-600">Test modu</p>
        <h1 className="text-lg font-extrabold text-navy-900">Gerçek ödeme alınmaz</h1>
        <p className="text-2xl font-extrabold text-navy-900">{formatTRY(payment.amount)}</p>
        {(["success", "failure"] as const).map((result) => (
          <form key={result} method="post" action="/api/payments/callback">
            <input type="hidden" name="token" value={token} />
            <input type="hidden" name="mockResult" value={result} />
            <button
              type="submit"
              className={`${BUTTON} ${result === "success" ? "bg-orange-500 text-white" : "border border-slate-200 text-slate-700"}`}
            >
              {result === "success" ? "Ödemeyi Onayla" : "Ödemeyi Reddet"}
            </button>
          </form>
        ))}
      </div>
    </main>
  );
}
