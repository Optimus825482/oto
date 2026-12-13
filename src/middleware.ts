import { NextResponse, type NextRequest } from "next/server";

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

/**
 * 1) Bakım modu kapısı için istek yolunu sunucu bileşenlerine iletir.
 * 2) /sunum* iç sunum sayfalarını oturumsuz erişime kapatır.
 * 3) Mutating API isteklerinde (iyzico callback/webhook ve cron hariç) Origin doğrulaması yapar.
 */
export function middleware(req: NextRequest) {
  const pathname = req.nextUrl.pathname;

  if (pathname.startsWith("/sunum")) {
    const hasSession = Boolean(req.cookies.get("obp_session")?.value);
    if (!hasSession) {
      return NextResponse.redirect(new URL("/giris", req.url));
    }
  }

  if (
    pathname.startsWith("/api/") &&
    MUTATING_METHODS.has(req.method) &&
    !pathname.startsWith("/api/payments/") &&
    !pathname.startsWith("/api/cron/")
  ) {
    const origin = req.headers.get("origin");
    const host = req.headers.get("host");
    if (origin && host) {
      try {
        if (new URL(origin).host !== host) {
          return NextResponse.json(
            { error: "Geçersiz istek kaynağı (CSRF)." },
            { status: 403 }
          );
        }
      } catch {
        return NextResponse.json(
          { error: "Geçersiz Origin başlığı." },
          { status: 403 }
        );
      }
    }
  }

  const headers = new Headers(req.headers);
  headers.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/|.*\\..*).*)", "/sunum/:path*", "/api/:path*"],
};
