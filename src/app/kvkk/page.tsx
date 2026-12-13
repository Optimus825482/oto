import type { Metadata } from "next";
import { LegalPage, CompanyBlock } from "@/components/storefront/LegalPage";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "KVKK Aydınlatma Metni",
  description: "6698 sayılı KVKK kapsamında kişisel verilerinizin işlenmesine ilişkin aydınlatma metni.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const company = await getCompanyInfo();
  return (
    <LegalPage title="KVKK Aydınlatma Metni" currentPath="/kvkk" company={company}>
      <section>
        <h2>1. Veri Sorumlusu</h2>
        <p>6698 sayılı Kişisel Verilerin Korunması Kanunu (&quot;KVKK&quot;) uyarınca kişisel verileriniz, veri sorumlusu sıfatıyla aşağıdaki firma tarafından işlenmektedir.</p>
        <div className="mt-3"><CompanyBlock company={company} /></div>
      </section>
      <section>
        <h2>2. İşlenen Kişisel Veriler</h2>
        <ul>
          <li>Kimlik ve iletişim: ad soyad, cep telefonu, e-posta, şehir</li>
          <li>Teslimat ve fatura: teslimat adresi, fatura tipi, vergi no / TCKN, vergi dairesi, firma ünvanı</li>
          <li>Araç ve talep bilgileri: şase (VIN) numarası, parça kodu, talep notları, yüklenen fotoğraflar</li>
          <li>İşlem güvenliği: IP adresi, tarayıcı bilgisi, işlem kayıtları</li>
          <li>Ödeme: kart bilgileriniz sitemizde saklanmaz; ödeme kuruluşunun güvenli sayfasında alınır, bize yalnızca işlem sonucu iletilir.</li>
        </ul>
      </section>
      <section>
        <h2>3. İşleme Amaçları ve Hukuki Sebepler</h2>
        <ul>
          <li>Talebinizin alınması, fiyatlandırılması ve size SMS / telefon ile iletilmesi (sözleşmenin kurulması ve ifası)</li>
          <li>Siparişin hazırlanması, test edilmesi, kargolanması, faturalanması (sözleşmenin ifası, hukuki yükümlülük)</li>
          <li>İade, garanti ve talep takibi süreçlerinin yürütülmesi</li>
          <li>Hukuki yükümlülüklerin yerine getirilmesi (vergi ve ticaret mevzuatı)</li>
          <li>Bilgi güvenliği ve dolandırıcılığın önlenmesi (meşru menfaat)</li>
        </ul>
      </section>
      <section>
        <h2>4. Verilerin Aktarılması</h2>
        <p>Verileriniz; yalnızca hizmetin gereği kadarıyla siparişi karşılayan tedarikçilere, kargo firmalarına, ödeme kuruluşuna, e-fatura / SMS hizmet sağlayıcılarına ve yetkili kamu kurumlarına aktarılabilir.</p>
      </section>
      <section>
        <h2>5. Toplama Yöntemi ve Saklama</h2>
        <p>Verileriniz web sitemiz üzerindeki formlar ve telefon görüşmeleri aracılığıyla elektronik ortamda toplanır. Yasal saklama süreleri boyunca (ör. fatura ve ticari defterler için 10 yıl) ve amaç için gerekli olduğu sürece saklanır, süre sonunda silinir, yok edilir veya anonim hale getirilir.</p>
      </section>
      <section>
        <h2>6. KVKK Madde 11 Kapsamındaki Haklarınız</h2>
        <ul>
          <li>Kişisel verilerinizin işlenip işlenmediğini öğrenme ve bilgi talep etme</li>
          <li>İşleme amacını ve amacına uygun kullanılıp kullanılmadığını öğrenme</li>
          <li>Yurt içinde / yurt dışında aktarıldığı üçüncü kişileri bilme</li>
          <li>Eksik veya yanlış işlenmişse düzeltilmesini isteme</li>
          <li>Silinmesini veya yok edilmesini isteme ve bunun aktarılan üçüncü kişilere bildirilmesini isteme</li>
          <li>Otomatik sistemlerle analiz sonucu aleyhinize bir sonuç çıkmasına itiraz etme</li>
          <li>Kanuna aykırı işlenmesi nedeniyle zarara uğramanız halinde zararın giderilmesini talep etme</li>
        </ul>
        <p className="mt-2">Başvurularınızı yukarıdaki iletişim bilgilerinden yazılı veya e-posta yoluyla iletebilirsiniz. Başvurular en geç 30 gün içinde sonuçlandırılır.</p>
      </section>
    </LegalPage>
  );
}
