import { notFound } from "next/navigation";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import type { LinkTypeOption, ProductLink } from "../links-types";
import { getRevisionView } from "../revision-form";
import { currentRevisionLinks, currentRevisionVideo, toRevisionLinkViews } from "../revision-links";
import { getOpenRevision, getPublishedRevisionValues } from "../revision-queries";
import { LockedNotice } from "./LockedNotice";
import { ProductLinksForm } from "./ProductLinksForm";

/**
 * Yayındaki ürünün bağlantılar ekranı (T-009 · AC-1.2.2-06). Veri çeken sunucu bileşeni; sayfa
 * `<Suspense>` içinde, oturum ve ürün ekibi üyeliği kontrolünden sonra çağırır.
 *  - açık revizyon yok: yayındaki bağlantılar ve video
 *  - taslak revizyon: taslaktaki öneri; kayıt aynı taslağa yazılır
 *  - incelemede: kilitli (geri çekme ürün sayfasında)
 * `liveLinks`: canlı `product_links` (kontrol sonucuyla); aynı adresli önerinin sonucu gösterilir.
 */
export async function PublishedProductLinks({
  productId,
  options,
  liveLinks,
}: {
  productId: string;
  options: LinkTypeOption[];
  liveLinks: ProductLink[];
}) {
  const [published, open] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
  ]);
  if (!published.ok) return <ErrorMessage message={published.error} />;
  if (published.data.kind === "not_found") notFound();
  if (!open.ok) return <ErrorMessage message={open.error} />;

  const revision = open.data;
  if (getRevisionView(revision) === "pending") return <LockedNotice mode="revision" />;

  const { values } = published.data.product;
  return (
    <ProductLinksForm
      productId={productId}
      updatedAt=""
      options={options}
      links={toRevisionLinkViews(currentRevisionLinks(values.links, revision?.changes), liveLinks)}
      videoUrl={currentRevisionVideo(values.video_url, revision?.changes)}
      revision={{ updatedAt: revision?.updated_at ?? null }}
    />
  );
}
