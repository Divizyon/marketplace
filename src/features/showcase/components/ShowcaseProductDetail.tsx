import { ProductDetail, type ProductDetailData } from "@/shared/product-detail/ProductDetail";
import { getProductLabels, listPublicGallery } from "../queries";
import { CopyLinkButton } from "./CopyLinkButton";

type Props = {
  productId: string;
  product: ProductDetailData;
  platform: string | null;
  partnerId: string | null;
};

/**
 * Vitrin ürün detayı (T-027): ortak detay bileşenine vitrin verisini (galeri, platform, partner)
 * ekler. Ürün durumu çağıranda (`toLookup`) kontrol edilmiştir: yalnızca Yayında ve Arşivlendi.
 * Sprint satırı ürün kaydında sprint alanı olana kadar gösterilmez (PO kararı, 8 Ara).
 * Teknoloji etiketleri `public_product_technologies` tipleri dev'e girince eklenecek (T-029 PR'ı).
 */
export async function ShowcaseProductDetail({ productId, product, platform, partnerId }: Props) {
  const [gallery, labels] = await Promise.all([
    listPublicGallery(productId),
    getProductLabels(platform, partnerId),
  ]);

  return (
    <>
      <ProductDetail
        product={product}
        images={gallery.ok ? gallery.data : undefined}
        platform_label={labels.platform}
        partner_name={labels.partner}
      />
      {gallery.ok ? null : <p className="muted">{gallery.error}</p>}
      <CopyLinkButton />
    </>
  );
}
