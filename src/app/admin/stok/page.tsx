import { redirect } from "next/navigation";

/** Beyin Stoğu, Ürün & Stok ile birleştirildi (pasif ürün = vitrinde olmayan stok). */
export default function StockRedirectPage() {
  redirect("/admin/urunler");
}
