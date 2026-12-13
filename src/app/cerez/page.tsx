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
        <p>Web sitemiz <strong>reklam, takip veya profilleme amaçlı üçüncü taraf çerezi kullanmaz</strong>. Ziyaretçi istatistikleri birinci taraf, çerezsiz ve kişisel olarak tanımlayıcı olmayan bir yöntemle toplu olarak ölçülür; bu nedenle ziyaretçiler için çerez onay bandı gerekmemektedir.</p>
      </section>
      <section>
        <h2>2. Kullandığımız Çerezler</h2>
        <ul>
          <li><strong>Oturum çerezi (zorunlu):</strong> Yalnızca tedarikçi, operasyon ve yönetim paneline giriş yapan kullanıcılar için oturumu sürdürmek amacıyla kullanılır. Güvenlik amacıyla HttpOnly olarak ayarlanır, oturum süresi sonunda geçersiz olur ve kimlik doğrulama dışında kullanılmaz.</li>
          <li><strong>Tarayıcı depolaması (zorunlu):</strong> Çevrimdışıyken oluşturulan taleplerin internet geri geldiğinde gönderilebilmesi ve uygulama önbelleği (PWA) için cihazınızda geçici olarak saklanır.</li>
        </ul>
      </section>
      <section>
        <h2>3. Çerezsiz Analitik</h2>
        <p>Sayfa görüntüleme gibi toplu ölçümler kendi sunucularımızda, çerez bırakmadan ve ziyaretçi profili oluşturmadan yapılır. Bu veriler üçüncü taraflarla paylaşılmaz.</p>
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
