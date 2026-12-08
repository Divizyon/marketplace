import Link from "next/link";

/**
 * Ürün sayfası 404'ü (AC-3.1.1-04, AC-1.1.4-04): kayıt yok, silinmiş, ya da Taslak, İnceleme
 * Bekliyor veya Yayından Kaldırıldı. Ürünün varlığı ya da durumu hakkında bilgi verilmez.
 */
export default function ProductNotFound() {
  return (
    <section className="stack">
      <p className="muted">404</p>
      <h1>Ürün Bulunamadı</h1>
      <p>Aradığınız ürün yayında değil ya da kaldırılmış olabilir.</p>
      <Link href="/">Vitrine dön</Link>
    </section>
  );
}
