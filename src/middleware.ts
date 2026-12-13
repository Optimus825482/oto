import { NextResponse, type NextRequest } from "next/server";

/**
 * Bakım modu kapısı için istek yolunu sunucu bileşenlerine iletir
 * (root layout pathname'i doğrudan okuyamaz). DB'ye dokunmaz.
 */
export function middleware(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set("x-pathname", req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  matcher: ["/((?!_next/|api/|.*\\..*).*)"],
};
