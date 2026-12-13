import type { Metadata } from "next";
import { LegalPage, CompanyBlock } from "@/components/storefront/LegalPage";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "Gizlilik Politikası",
  description: "Kişisel verilerin korunması, güvenlik ve üçüncü taraf paylaşımlarına ilişkin gizlilik politikamız.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const company = await getCompanyInfo();
  return (
    <LegalPage title="Gizlilik Politikası" currentPath="/gizlilik" company={company}>
      <section>
        <h2>1. Genel</h2>
        <p>{company.companyName} olarak gizliliğinize önem veriyoruz. Bu politika, web sitemizi ve hizmetlerimizi kullanırken hangi bilgileri neden topladığımızı açıklar. Ayrıntılı bilgi için <a href="/kvkk">KVKK Aydınlatma Metni</a>&apos;ne bakınız.</p>
      </section>
      <section>
        <h2>2. Topladığımız Bilgiler</h2>
        <ul>
          <li>Talep formunda verdiğiniz telefon, ad, parça kodu, şase numarası ve notlar</li>
          <li>Sipariş sırasında verdiğiniz ad, e-posta, şehir, teslimat ve fatura bilgileri</li>
          <li>Giriş yapan kullanıcılar için oturum bilgileri</li>
          <li>Çerezsiz, toplu kullanım istatistikleri (bkz. <a href="/cerez">Çerez Politikası</a>)</li>
        </ul>
      </section>
      <section>
        <h2>3. Bilgilerin Kullanımı</h2>
        <p>Bilgileriniz talebinizi yanıtlamak, siparişi tamamlamak, fatura kesmek, iade ve destek süreçlerini yürütmek ve yasal yükümlülükleri yerine getirmek için kullanılır. Verileriniz reklam amacıyla satılmaz veya kiralanmaz.</p>
      </section>
      <section>
        <h2>4. Paylaşım</h2>
        <p>Bilgileriniz yalnızca siparişin gerçekleşmesi için gereken tedarikçi, kargo, ödeme ve e-fatura / SMS sağlayıcılarıyla ve yasal zorunluluk halinde yetkili kurumlarla paylaşılır.</p>
      </section>
      <section>
        <h2>5. Ödeme Güvenliği</h2>
        <p>Kart bilgileriniz sitemizde veya sunucularımızda saklanmaz. Ödeme, lisanslı ödeme kuruluşunun güvenli (3D Secure) sayfasında alınır.</p>
      </section>
      <section>
        <h2>6. Güvenlik ve Saklama</h2>
        <p>Verileriniz erişim kontrolü, şifreli bağlantı (HTTPS) ve yetkilendirme önlemleriyle korunur. Yasal süreler dolduğunda silinir veya anonimleştirilir.</p>
      </section>
      <section>
        <h2>7. Haklarınız ve İletişim</h2>
        <p>Verilerinize ilişkin taleplerinizi aşağıdaki bilgilerle iletebilirsiniz.</p>
        <div className="mt-3"><CompanyBlock company={company} /></div>
      </section>
    </LegalPage>
  );
}
