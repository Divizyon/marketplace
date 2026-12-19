import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";
import { Notice } from "@/shared/ui/Notice";
import { listRevisionImageViews } from "../image-queries";
import { categoryUnit } from "@/shared/units/units";
import { parseVideoUrl } from "../links-schemas";
import { getProductPeriod, hasLiveEligibleLink, listProductFormOptions } from "../queries";
import {
  saveRevision,
  setPublishedMaturity,
  submitRevision,
  withdrawRevision,
} from "../revision-actions";
import { getRevisionView, toRevisionFormValues, toSavedRevision } from "../revision-form";
import { removeRevisionImageAction, reorderRevisionGalleryAction } from "../revision-image-actions";
import { currentRevisionImages } from "../revision-images";
import { getOpenRevision, getPublishedRevisionValues } from "../revision-queries";
import notice from "./notice.module.css";
import { PublishedMaturityControl } from "./PublishedMaturityControl";
import { PublishedRevisionWorkspace } from "./PublishedRevisionWorkspace";
import { WithdrawRevisionDialog } from "./WithdrawRevisionDialog";

/**
 * Yayındaki ürünü güncelleme ekranı (T-006 · US-1.1.5). Veri çeken sunucu bileşeni; sayfa
 * `<Suspense>` içinde, oturum ve ürün ekibi üyeliği kontrolünden sonra çağırır.
 *  - açık revizyon yok: form yayındaki değerlerle
 *  - taslak revizyon: yayındaki değerler + revizyonun `changes`'i; kaydet ve incelemeye gönder
 *  - incelemede: form kilitli, "Geri çek"
 * Olgunluk seviyesi ve ürün ekibi incelemesiz, hemen yansır; ikisi formun dışındadır.
 *
 * Görseller (T-008 · AC-1.2.1-07) de revizyona girer: ekranda açık revizyonun önerdiği liste,
 * yoksa yayındaki liste düzenlenir. İmzalı URL'ler sayfanın `requireProductMember` kontrolünden
 * sonra üretilir (ADR v8 §4.3 · önizlemede yetki). Vitrin onaya kadar yayındaki görselleri gösterir.
 */
export async function PublishedProductEditor({ productId }: { productId: string }) {
  const [published, open, options, links, period] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
    listProductFormOptions(),
    hasLiveEligibleLink(productId),
    getProductPeriod(productId),
  ]);
  if (!published.ok) return <ErrorMessage message={published.error} />;
  if (published.data.kind === "not_found") notFound();
  if (!open.ok) return <ErrorMessage message={open.error} />;
  if (!options.ok) return <ErrorMessage message={options.error} />;
  if (!links.ok) return <ErrorMessage message={links.error} />;

  const product = published.data.product;
  const revision = open.data;
  const view = getRevisionView(revision);
  const images = await listRevisionImageViews(
    currentRevisionImages(product.values.images, revision?.changes),
  );

  return (
    <>
      {view === "pending" && revision ? (
        <Notice
          tone="info"
          role="status"
          title={<h2 className={notice.heading}>Güncelleme incelemede</h2>}
        >
          <p>
            Program Ekibi karar verene kadar alanlar kilitli; vitrinde yayındaki sürüm görünür.
            Değişiklik yapmak için güncellemeyi geri çekin.
          </p>
          <WithdrawRevisionDialog
            productId={productId}
            revisionId={revision.id}
            action={withdrawRevision}
          />
        </Notice>
      ) : (
        <p className={layout.lead}>
          Değişiklikler (görseller dahil) kaydedildikten sonra incelemeye gönderilir; onaylanana
          kadar vitrinde yayındaki sürüm görünür.
        </p>
      )}

      {/* key: gönderim (draft → pending) ve geri çekme (pending → yok) formu yeniden kurar; eski
          başarı mesajı ve revizyon sürümü kalmaz. İlk kayıtta key değişmez ("edit"), form
          kurulmaz ve başarı mesajı görünür kalır. */}
      <PublishedRevisionWorkspace
        key={view === "pending" && revision ? `pending:${revision.id}` : "edit"}
        productId={productId}
        options={options.data}
        period={period}
        initial={{
          values: toRevisionFormValues(product, revision),
          updatedAt: revision?.updated_at ?? "",
        }}
        revision={{
          actions: { save: saveRevision, submit: submitRevision },
          current: toSavedRevision(revision),
          locked: view === "pending",
        }}
        images={images}
        imageActions={{ remove: removeRevisionImageAction, reorder: reorderRevisionGalleryAction }}
      />

      <PublishedMaturityControl
        productId={productId}
        productUpdatedAt={product.updated_at}
        options={options.data.maturity_levels}
        maturity={product.maturity}
        hasLiveEligibleLink={links.data}
        hasValidVideo={
          product.values.video_url !== null && parseVideoUrl(product.values.video_url) !== null
        }
        unit={categoryUnit(options.data.categories, product.values.category)}
        action={setPublishedMaturity}
      />

      <section className={layout.stack_tight}>
        <h2>Bağlantılar ve tanıtım videosu</h2>
        <p className={layout.muted}>
          Bağlantı ve video değişiklikleri de bu güncellemeye girer ve birlikte incelemeye
          gönderilir.
        </p>
        <p>
          <Link href={`/products/${productId}/links`}>Bağlantıları düzenle</Link>
        </p>
      </section>

      <section className={layout.stack_tight}>
        <h2>Ürün ekibi</h2>
        <p className={layout.muted}>Ekip değişiklikleri incelemeye gitmez, hemen yansır.</p>
        <p>
          <Link href={`/products/${productId}/team`}>Ürün ekibini yönet</Link>
        </p>
      </section>
    </>
  );
}
