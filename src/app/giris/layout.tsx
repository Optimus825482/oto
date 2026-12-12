import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Giriş",
  description:
    "OtoBeyinPazari operasyon, test laboratuvarı ve tedarikçi paneline güvenli giriş.",
  robots: { index: false, follow: false },
};

export default function LoginLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
