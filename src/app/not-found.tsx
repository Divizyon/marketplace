import type { Metadata } from "next";
import Link from "next/link";

// notFound() çağıran sayfalar (ürünü düzenle, ürün ekibi, bağlantılar, inceleme önizlemesi) kendi
// sabit başlıklarını taşır; 404'te sekme başlığı o sayfanın adıyla kalmasın (T-005 · TS-F1.1-051).
export const metadata: Metadata = { title: "Sayfa bulunamadı" };

export default function NotFound() {
  return (
    <section className="stack">
      <h1>Sayfa bulunamadı</h1>
      <Link href="/">Vitrine dön</Link>
    </section>
  );
}
