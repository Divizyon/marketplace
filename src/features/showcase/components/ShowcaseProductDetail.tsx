import { Suspense, type ReactNode } from "react";
import { isProductMember, isProgramTeam } from "@/lib/auth/permissions";
import { MarkdownDescription } from "@/shared/product-detail/MarkdownDescription";
import { ProductDetail, type ProductDetailData } from "@/shared/product-detail/ProductDetail";
import { Breadcrumb } from "@/shared/ui/Breadcrumb";
import { category_label } from "../other-category";
import layout from "@/shared/ui/layout.module.css";
import {
  getProductLabels,
  getPublicProductTeam,
  getPublicSprintName,
  listPublicCoverUrls,
  listPublicLogoUrls,
  listPublicGallery,
  listPublicProductLinks,
  listPublicProductMembers,
  listPublicProductTechnologies,
} from "../queries";
import { getLikeState } from "../likes";
import { listProductPeriods } from "../periods";
import { listProductViews } from "../views";
import { team_href } from "../team/links";
import { CopyLinkButton } from "./CopyLinkButton";
import { LikeButton } from "./LikeButton";
import { ProductComments } from "./ProductComments";
import { RecordVisit, SaveButton } from "./SaveButton";
import { ViewCount } from "./ViewCount";
import styles from "./ShowcaseProductDetail.module.css";

type Props = {
  productId: string;
  /** İkonun vitrin kartındaki ikondan dönüşmesi için (`icon-<slug>`). */
  slug: string;
  product: ProductDetailData;
  platforms: readonly string[];
  partnerId: string | null;
  /** Tek tip YouTube/Loom/Vimeo adresi (`toLookup`); yoksa `null`. */
  videoUrl: string | null;
  supportEmail: string | null;
  /** Oturum açık mı: girişsizde "Kaydet" girişe yönlendirir, ürün "Son baktıkların"a yazılmaz (T-153). */
  signedIn: boolean;
  /** Ürün başlığının üstündeki etiketler ve sayfa sonundaki öneriler (koleksiyonlar, T-130). */
  tags?: ReactNode;
  related?: ReactNode;
};

/**
 * Vitrin ürün detayı (T-027, T-028): ortak detay bileşenine vitrin verisini (galeri, platform,
 * partner, bağlantılar, tanıtım videosu, ekip, destek e-postası) verir. Ürün durumu çağıranda (`toLookup`)
 * kontrol edilmiştir: yalnızca Yayında ve Arşivlendi. Video da yalnızca bu durumlarda görünür
 * (AC-3.2.1-02). Olmayan bilgi prop olarak verilmez, bölümü çizilmez (AC-3.2.1-04).
 * Sprint satırı yalnız kaynağı Sprint case olan üründe, sprint adıyla gösterilir (PO kararı 8 Ara, PO notu
 * 16 Ara; `getPublicSprintName`).
 * Kategori okunur adıyla (sözlükte yoksa koduyla), teknoloji etiketleri sözlük sırasıyla
 * gösterilir (AC-3.1.1-02, TS-F3.1-004).
 * Dönem ürün adının altında "Dönem: <ad>" olarak, o dönemle filtreleyen bağlantıyla gösterilir;
 * dönemsiz üründe ya da dönem okunamazsa satır çizilmez (US-6.3.3, AC-6.3.3-01/02).
 * Geliştiren ekibin adı ekip sayfasına bağlanır (T-118 · AC-7.3.1-04).
 * Altında göz ikonuyla son 30 günün görüntülenme sayısı (T-140); sayı okunamazsa satır çizilmez.
 * Ekip rol etiketiyle gösterilir; profili açık üyede ad-soyadı profil bağlantısıyla gelir, kapalı olan
 * "Ekip üyesi · rol" kalır (AC-3.2.1-03, profil gizliliği #155).
 * "Beğen" Kaydet'in solundadır; beğeni sayısı bilgi şeridinde Güncelleme'den önce durur (T-152).
 * Sayı ve beğeni yalnız Yayında üründe vardır: arşivlenmiş üründe görünüm satır döndürmez.
 * "Geliştiren ekip" başın hemen altında, bilgi şeridi Yorumlar'ın üstündedir (geri bildirim 20–21).
 * "Yorumlar" Ürün bilgileri'nin üstündedir ve yalnız Yayında üründe çizilir (T-154); kendi sınırında
 * yüklenir, sayfanın geri kalanını bekletmez.
 * PO geri bildirimi: ürün ekibi üyesi kendi ürününde "Beğen"i görmez (sayı görünür); Program Ekibi
 * onaylı yorumlarda "Kaldır" görür. İkisi de yalnız girişte ve Yayında üründe okunur (`lib/auth`).
 */
export async function ShowcaseProductDetail({
  productId,
  slug,
  product,
  platforms,
  partnerId,
  videoUrl,
  supportEmail,
  signedIn,
  tags,
  related,
}: Props) {
  const [
    gallery,
    labels,
    links,
    members,
    technologies,
    periods,
    team,
    sprintName,
    covers,
    logos,
    likeState,
    viewer,
    views,
  ] = await Promise.all([
    listPublicGallery(productId),
    getProductLabels(product.category || null, platforms, partnerId),
    listPublicProductLinks(productId),
    listPublicProductMembers(productId),
    listPublicProductTechnologies(productId),
    listProductPeriods([productId]),
    getPublicProductTeam(productId),
    getPublicSprintName(productId),
    listPublicCoverUrls([productId]),
    listPublicLogoUrls([productId]),
    getLikeState(productId, signedIn),
    signedIn && !product.isArchived ? readViewer(productId) : NO_VIEWER,
    listProductViews([productId]),
  ]);

  const category = category_label(product.category, labels.category);
  const personal = {
    slug,
    name: product.name,
    summary: product.summary,
    category,
  };

  const cover_url = covers.ok ? (covers.data.get(productId) ?? null) : null;
  // İkon: logo varsa logo, yoksa kapak (T-156). Banner her zaman kapaktır.
  const icon_url = (logos.ok ? logos.data.get(productId) : null) ?? cover_url;

  return (
    <div className={styles.page}>
      <Breadcrumb items={[{ label: "Vitrin", href: "/" }, { label: product.name }]} />
      <ProductDetail
        icon_url={icon_url}
        cover_url={cover_url}
        icon_transition_name={`icon-${slug}`}
        byline={
          tags || views ? (
            <>
              {views ? (
                <p>
                  <ViewCount count={views.get(productId) ?? 0} />
                </p>
              ) : null}
              {tags}
            </>
          ) : undefined
        }
        product={{ ...product, category }}
        descriptionContent={<MarkdownDescription source={product.description} />}
        images={gallery.ok ? gallery.data : undefined}
        links={links.ok ? links.data : undefined}
        members={members.ok ? members.data : undefined}
        video_url={videoUrl}
        support_email={supportEmail}
        platform_labels={labels.platforms}
        partner_name={labels.partner}
        sprint_name={sprintName}
        technology_labels={technologies.ok ? technologies.data : undefined}
        period={periods.ok ? periods.data.get(productId) : undefined}
        team={
          team ? { name: team.name, href: team.slug ? team_href(team.slug) : undefined } : undefined
        }
        likes={product.isArchived ? undefined : likeState.likes}
        comments={
          product.isArchived ? undefined : (
            <Suspense fallback={null}>
              <ProductComments
                productId={productId}
                slug={slug}
                signedIn={signedIn}
                canModerate={viewer.programTeam}
              />
            </Suspense>
          )
        }
        actions={
          <div className={styles.share}>
            {product.isArchived || viewer.member ? null : (
              <LikeButton
                productId={productId}
                slug={slug}
                signedIn={signedIn}
                liked={likeState.liked}
              />
            )}
            <SaveButton product={personal} signedIn={signedIn} />
            <CopyLinkButton />
          </div>
        }
      />
      <RecordVisit product={personal} signedIn={signedIn} />
      {gallery.ok ? null : <p className={`${layout.muted} ${layout.small}`}>{gallery.error}</p>}
      {links.ok ? null : <p className={`${layout.muted} ${layout.small}`}>{links.error}</p>}
      {members.ok ? null : <p className={`${layout.muted} ${layout.small}`}>{members.error}</p>}
      {technologies.ok ? null : (
        <p className={`${layout.muted} ${layout.small}`}>{technologies.error}</p>
      )}
      {related}
    </div>
  );
}

type Viewer = { member: boolean; programTeam: boolean };
const NO_VIEWER: Viewer = { member: false, programTeam: false };

/**
 * Oturumdaki kişinin ürün ekibi üyeliği ve Program Ekibi rolü. Okuma hatası sayfayı düşürmez:
 * üyelik okunamazsa "Beğen" görünür (veritabanı üyenin beğenisine izin verir), rol okunamazsa
 * "Kaldır" çizilmez (asıl yetki server action'da ve RPC'de denetlenir).
 */
async function readViewer(productId: string): Promise<Viewer> {
  const [member, programTeam] = await Promise.all([
    isProductMember(productId).catch((error: unknown) => {
      console.error("[showcase] isProductMember:", error);
      return false;
    }),
    isProgramTeam().catch((error: unknown) => {
      console.error("[showcase] isProgramTeam:", error);
      return false;
    }),
  ]);
  return { member, programTeam };
}
