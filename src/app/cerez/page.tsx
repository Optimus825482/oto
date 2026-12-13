import type { Metadata } from "next";
import { LegalPage, CompanyBlock } from "@/components/storefront/LegalPage";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "Çerez Politikası",
  description: "Sitemizde kullanılan çerezler ve çerezsiz analitik yaklaşımımız hakkında bilgi.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const company = await getCompanyInfo();
  return (
    <LegalPage title="Çerez Politikası" currentPath="/cerez" company={company}>
      <section>
        <h2>1. Özet</h2>
        <p>Web sitemizde oturum ve uygulama işleyişi için zorunlu çerezler kullanılır. Reklam veya profilleme amacıyla izinsiz üçüncü taraf çerezi yüklenmez; Google Analytics 4 ve Microsoft Clarity gibi analiz araçları yalnızca vitrin sayfalarında ve açık onayınızla etkinleştirilir.</p>
      </section>
      <section>
        <h2>2. Kullandığımız Çerezler ve Depolama</h2>
        <ul>
          <li><strong>Oturum çerezi (zorunlu):</strong> Yalnızca giriş yapan kullanıcılar (müşteri, tedarikçi, operasyon ve yönetim) için oturumu sürdürmek amacıyla kullanılır. Güvenlik amacıyla HttpOnly olarak ayarlanır, oturum süresi sonunda geçersiz olur ve kimlik doğrulama dışında kullanılmaz.</li>
          <li><strong>Tarayıcı depolaması (zorunlu):</strong> Çevrimdışıyken oluşturulan taleplerin internet geri geldiğinde gönderilebilmesi, çerez tercihinizin hatırlanması ve uygulama önbelleği (PWA) için cihazınızda geçici olarak saklanır.</li>
        </ul>
      </section>
      <section>
        <h2>3. Birinci Taraf ve Onaylı Analitik</h2>
        <p>Birinci taraf ölçümler kendi sunucularımızda, kişisel olarak tanımlayıcı veri toplamadan yapılır. Üçüncü taraf analiz araçları (Google Analytics 4 ve Microsoft Clarity) yalnızca çerez bandında &ldquo;Kabul Et&rdquo; seçeneğini onaylamanız halinde vitrin sayfalarında yüklenir; ödeme, teklif, takip, hesap ve yönetim ekranlarında hiçbir zaman çalıştırılmaz.</p>
      </section>
      <section>
        <h2>4. Çerezleri Yönetme</h2>
        <p>Tarayıcı ayarlarınızdan çerezleri silebilir veya engelleyebilirsiniz. Oturum çerezini engellemeniz halinde panele giriş yapamazsınız.</p>
      </section>
      <section>
        <h2>5. İletişim</h2>
        <CompanyBlock company={company} />
      </section>
    </LegalPage>
  );
}
