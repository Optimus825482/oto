import Link from "next/link";
import type { CompanyInfo } from "@/lib/company-info";

interface FooterProps {
  company: CompanyInfo;
}

/** Sunucu bileşeni: firma bilgisi prop olarak gelir, istemci isteği yok. */
export function Footer({ company }: FooterProps) {
  return (
    <footer className="bg-navy-950 text-slate-300 border-t border-navy-800 text-sm no-print">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 flex flex-col sm:flex-row sm:justify-between gap-8">
        <address className="not-italic space-y-1.5">
          <p className="font-bold text-white">{company.companyName}</p>
          <p>{company.companyAddress}</p>
          <p>
            <a
              href={`tel:${company.companyPhone.replace(/[^\d+]/g, "")}`}
              className="font-semibold text-white hover:text-orange-400"
            >
              {company.companyPhone}
            </a>
          </p>
          <p>{company.workingHours}</p>
          {company.companyEmail && (
            <a
              href={`mailto:${company.companyEmail}`}
              className="block break-all hover:text-orange-400"
            >
              {company.companyEmail}
            </a>
          )}
        </address>
        <nav aria-label="Alt menü" className="flex flex-col items-start gap-2.5">
          <Link href="/takip" className="hover:text-orange-400">Sipariş Takip</Link>
          <Link href="/tedarikci-basvuru" className="hover:text-orange-400">Tedarikçi Ol</Link>
          <Link href="/bayi-basvuru" className="hover:text-orange-400">B2B Bayi Başvurusu</Link>
          <Link href="/giris" className="hover:text-orange-400">Tedarikçi Girişi</Link>
        </nav>
        <nav aria-label="Yasal" className="flex flex-col items-start gap-2.5">
          <Link href="/kvkk" className="hover:text-orange-400">KVKK Aydınlatma Metni</Link>
          <Link href="/gizlilik" className="hover:text-orange-400">Gizlilik Politikası</Link>
          <Link href="/mesafeli-satis" className="hover:text-orange-400">Mesafeli Satış Sözleşmesi</Link>
          <Link href="/iade-kosullari" className="hover:text-orange-400">İade Koşulları</Link>
          <Link href="/cerez" className="hover:text-orange-400">Çerez Politikası</Link>
        </nav>
      </div>
      <div className="border-t border-navy-800 px-4 py-4 text-center text-xs text-slate-400 space-y-1">
        <p>Test Garantili Merkezi Tedarik • Güvenli 3D Ödeme • Kurumsal E-Fatura • 14 Gün Koşulsuz İade</p>
        <p>© 2026 {company.companyName}</p>
      </div>
    </footer>
  );
}
