import { ProductDetail, type ProductDetailData } from "@/shared/product-detail/ProductDetail";
import { getProductLabels, listPublicGallery, listPublicProductLinks } from "../queries";
import { CopyLinkButton } from "./CopyLinkButton";

type Props = {
  productId: string;
  product: ProductDetailData;
  platform: string | null;
  partnerId: string | null;
  /** Tek tip YouTube/Loom adresi (`toLookup`); yoksa `null`. */
  videoUrl: string | null;
  supportEmail: string | null;
};

/**
 * Vitrin ürün detayı (T-027, T-028): ortak detay bileşenine vitrin verisini (galeri, platform,
 * partner, bağlantılar, tanıtım videosu, destek e-postası) verir. Ürün durumu çağıranda (`toLookup`)
 * kontrol edilmiştir: yalnızca Yayında ve Arşivlendi. Video da yalnızca bu durumlarda görünür
 * (AC-3.2.1-02). Olmayan bilgi prop olarak verilmez, bölümü çizilmez (AC-3.2.1-04).
 * Sprint satırı ürün kaydında sprint alanı olana kadar gösterilmez (PO kararı, 8 Ara).
 * Teknoloji etiketleri `public_product_technologies` tipleri dev'e girince eklenecek (T-029 PR'ı).
 * Ekip bölümü `public_product_members` tipleri üretilince bağlanacak (T-028, Veri #168).
 */
export async function ShowcaseProductDetail({
  productId,
  product,
  platform,
  partnerId,
  videoUrl,
  supportEmail,
}: Props) {
  const [gallery, labels, links] = await Promise.all([
    listPublicGallery(productId),
    getProductLabels(platform, partnerId),
    listPublicProductLinks(productId),
  ]);

  return (
    <>
      <ProductDetail
        product={product}
        images={gallery.ok ? gallery.data : undefined}
        links={links.ok ? links.data : undefined}
        video_url={videoUrl}
        support_email={supportEmail}
        platform_label={labels.platform}
        partner_name={labels.partner}
      />
      {gallery.ok ? null : <p className="muted">{gallery.error}</p>}
      {links.ok ? null : <p className="muted">{links.error}</p>}
      <CopyLinkButton />
    </>
  );
}
