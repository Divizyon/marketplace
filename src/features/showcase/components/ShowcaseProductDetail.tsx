import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { ProductDetail, type ProductDetailData } from "@/shared/product-detail/ProductDetail";
import {
  getProductLabels,
  listPublicGallery,
  listPublicProductLinks,
  listPublicProductMembers,
} from "../queries";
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
 * partner, bağlantılar, tanıtım videosu, ekip, destek e-postası) verir. Ürün durumu çağıranda (`toLookup`)
 * kontrol edilmiştir: yalnızca Yayında ve Arşivlendi. Video da yalnızca bu durumlarda görünür
 * (AC-3.2.1-02). Olmayan bilgi prop olarak verilmez, bölümü çizilmez (AC-3.2.1-04).
 * Sprint satırı ürün kaydında sprint alanı olana kadar gösterilmez (PO kararı, 8 Ara).
 * Teknoloji etiketleri `public_product_technologies` tipleri dev'e girince eklenecek (T-029 PR'ı).
 * Ekip yalnızca rol etiketiyle gösterilir: "Ekip üyesi · rol" (AC-3.2.1-03, PO kararı 8–9 Ara).
 */
export async function ShowcaseProductDetail({
  productId,
  product,
  platform,
  partnerId,
  videoUrl,
  supportEmail,
}: Props) {
  const [gallery, labels, links, members] = await Promise.all([
    listPublicGallery(productId),
    getProductLabels(platform, partnerId),
    listPublicProductLinks(productId),
    listPublicProductMembers(productId),
  ]);

  return (
    <>
      <ProductDetail
        product={product}
        descriptionContent={<MarkdownDescription source={product.description} />}
        images={gallery.ok ? gallery.data : undefined}
        links={links.ok ? links.data : undefined}
        members={members.ok ? members.data : undefined}
        video_url={videoUrl}
        support_email={supportEmail}
        platform_label={labels.platform}
        partner_name={labels.partner}
      />
      {gallery.ok ? null : <p className="muted">{gallery.error}</p>}
      {links.ok ? null : <p className="muted">{links.error}</p>}
      {members.ok ? null : <p className="muted">{members.error}</p>}
      <CopyLinkButton />
    </>
  );
}
