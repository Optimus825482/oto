import type { Metadata } from "next";
import { LegalPage, CompanyBlock } from "@/components/storefront/LegalPage";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "İade Koşulları",
  description: "14 gün iade hakkı, test onaylı parça iadesi ve süreç adımları.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const company = await getCompanyInfo();
  return (
    <LegalPage title="İade Koşulları" currentPath="/iade-kosullari" company={company}>
      <section>
        <h2>1. 14 Gün İade Hakkı</h2>
        <p>Teslim tarihinden itibaren 14 gün içinde, gerekçe göstermeksizin iade talebinde bulunabilirsiniz. İade talebinizi sipariş takip sayfanızdan veya aşağıdaki iletişim bilgilerinden iletebilirsiniz.</p>
      </section>
      <section>
        <h2>2. Test Onaylı Parça ve İade Şartları</h2>
        <p>Tüm parçalar gönderilmeden önce test edilir ve test sertifikası ile hologram mühür koduyla teslim edilir. İadenin kabul edilebilmesi için:</p>
        <ul>
          <li>Parça takılmamış / programlanmamış / kodlanmamış olmalı, fiziksel hasar görmemiş olmalıdır.</li>
          <li>Hologram mühür ve etiketler bozulmamış, orijinal ambalaj ile gönderilmelidir.</li>
          <li>Fatura ve test sertifikası parça ile birlikte iade edilmelidir.</li>
        </ul>
        <p className="mt-2">Mührü bozulmuş, takılıp çalıştırılmış veya hasar görmüş parçalarda tüketici mevzuatındaki istisnalar uygulanır; parçanın kusurlu çıkması halinde ise ayıplı mal hükümleri ve garanti geçerlidir.</p>
      </section>
      <section>
        <h2>3. Şaseye Özel Programlama Hizmeti</h2>
        <p>Aracınızın şase numarasına göre programlanan / klonlanan ürünler kişiye özel hazırlandığından, mevzuattaki cayma hakkı istisnaları kapsamında olabilir. Bu durum sipariş öncesinde ön bilgilendirmede belirtilir.</p>
      </section>
      <section>
        <h2>4. Eski Parça (Core) İadesi</h2>
        <p>Eski parça iadesi seçeneğiyle alınan siparişlerde, eski parçanın belirtilen süre içinde gönderilmesi gerekir. Gönderilmeyen parçalar için indirim tutarı tahsil edilebilir.</p>
      </section>
      <section>
        <h2>5. Geri Ödeme</h2>
        <p>İade edilen parça tarafımıza ulaşıp kontrolden geçtikten sonra, bedel en geç 14 gün içinde ödeme yaptığınız yönteme iade edilir.</p>
      </section>
      <section>
        <h2>6. İletişim</h2>
        <CompanyBlock company={company} />
      </section>
    </LegalPage>
  );
}
