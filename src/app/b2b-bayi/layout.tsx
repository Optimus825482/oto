import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "B2B Bayi Başvurusu",
  description:
    "Oto servisleri ve yedek parça bayileri için toptan fiyat, öncelikli tedarik ve test garantili parça ağı.",
};

export default function B2BLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return children;
}
