import type { Metadata } from "next";
import { LegalPage, CompanyBlock } from "@/components/storefront/LegalPage";
import { getCompanyInfo } from "@/lib/company";

export const metadata: Metadata = {
  title: "Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formu",
  description: "6502 sayılı Kanun ve Mesafeli Sözleşmeler Yönetmeliği kapsamında ön bilgilendirme ve satış sözleşmesi.",
};

export const dynamic = "force-dynamic";

export default async function Page() {
  const company = await getCompanyInfo();
  return (
    <LegalPage title="Mesafeli Satış Sözleşmesi ve Ön Bilgilendirme Formu" currentPath="/mesafeli-satis" company={company}>
      <section>
        <h2>1. Taraflar</h2>
        <p><strong>SATICI:</strong></p>
        <div className="mt-2"><CompanyBlock company={company} /></div>
        <p className="mt-3"><strong>ALICI:</strong> Sipariş formunda ad, adres ve iletişim bilgilerini beyan eden kişi. Alıcı bilgileri sipariş anında kayıt altına alınır.</p>
      </section>
      <section>
        <h2>2. Konu</h2>
        <p>Bu sözleşme, ALICI&apos;nın internet sitesi üzerinden sipariş verdiği, nitelikleri ve satış bedeli sipariş sayfasında belirtilen test edilmiş otomotiv elektronik parçasının (ECU / beyin vb.) satışı ve teslimine ilişkin tarafların hak ve yükümlülüklerini 6502 sayılı Tüketicinin Korunması Hakkında Kanun ve Mesafeli Sözleşmeler Yönetmeliği uyarınca düzenler.</p>
      </section>
      <section>
        <h2>3. Ürün, Fiyat ve Ödeme</h2>
        <ul>
          <li>Ürünün adı, parça kodu, adedi ve toplam bedeli (KDV, test ve kargo dahil) sipariş sayfasında ve ödeme öncesinde ALICI&apos;ya gösterilir.</li>
          <li>Seçilmesi halinde şaseye göre programlama bedeli ve eski parça iadesi indirimi toplam bedele yansıtılır.</li>
          <li>Ödeme, ödeme kuruluşunun güvenli 3D Secure sayfasında kredi / banka kartı ile yapılır. Kart bilgileri SATICI tarafından saklanmaz.</li>
        </ul>
      </section>
      <section>
        <h2>4. Teslimat</h2>
        <p>Ürün, ödemenin onaylanmasının ve test işleminin tamamlanmasının ardından ALICI&apos;nın bildirdiği teslimat adresine kargo ile gönderilir. Teslimat süresi, yasal azami süre olan 30 günü geçmez. Ürün; test sertifikası, hologram mühür kodu ve e-fatura ile birlikte teslim edilir.</p>
      </section>
      <section>
        <h2>5. Cayma Hakkı</h2>
        <p>ALICI, ürünün tesliminden itibaren 14 gün içinde herhangi bir gerekçe göstermeksizin ve cezai şart ödemeksizin cayma hakkını kullanabilir. Cayma bildirimi yazılı olarak veya SATICI&apos;nın iletişim bilgilerinden yapılır. Ayrıntılar ve istisnalar için <a href="/iade-kosullari">İade Koşulları</a> sayfasına bakınız.</p>
        <p className="mt-2">Mesafeli Sözleşmeler Yönetmeliği m.15 uyarınca ALICI&apos;nın istekleri veya kişisel ihtiyaçları doğrultusunda hazırlanan (ör. şaseye göre programlanmış) ürünlerde ve teslimden sonra ambalajı, mührü açılmış ve iadesi sağlık / uygunluk bakımından uygun olmayan ürünlerde cayma hakkı kullanılamayabilir.</p>
      </section>
      <section>
        <h2>6. Geri Ödeme</h2>
        <p>Cayma bildiriminin ve iade edilen ürünün SATICI&apos;ya ulaşmasından itibaren en geç 14 gün içinde ödenen bedel, ALICI&apos;nın ödeme yaptığı yöntemle iade edilir.</p>
      </section>
      <section>
        <h2>7. Ayıplı Mal ve Garanti</h2>
        <p>ALICI, ayıplı mal halinde 6502 sayılı Kanun&apos;daki seçimlik haklarına (bedel iadesi, ayıpsız misli ile değişim, bedel indirimi, ücretsiz onarım) sahiptir.</p>
      </section>
      <section>
        <h2>8. Uyuşmazlık Çözümü</h2>
        <p>Uyuşmazlıklarda, parasal sınırlar dahilinde ALICI&apos;nın yerleşim yerindeki Tüketici Hakem Heyetleri ve Tüketici Mahkemeleri yetkilidir.</p>
      </section>
      <section>
        <h2>9. Yürürlük</h2>
        <p>ALICI, sipariş vermeden önce bu sözleşme ve ön bilgilendirme formunu okuduğunu ve elektronik ortamda onayladığını kabul eder. Kişisel verilerin işlenmesi için <a href="/kvkk">KVKK Aydınlatma Metni</a>&apos;ne bakınız.</p>
      </section>
    </LegalPage>
  );
}
