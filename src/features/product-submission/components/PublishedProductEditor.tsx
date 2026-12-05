import Link from "next/link";
import { notFound } from "next/navigation";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { hasLiveEligibleLink, listProductFormOptions } from "../queries";
import {
  saveRevision,
  setPublishedMaturity,
  submitRevision,
  withdrawRevision,
} from "../revision-actions";
import { getRevisionView, toRevisionFormValues, toSavedRevision } from "../revision-form";
import {
  getLatestRejectedRevision,
  getOpenRevision,
  getPublishedRevisionValues,
} from "../revision-queries";
import { ProductForm } from "./ProductForm";
import { PublishedMaturityControl } from "./PublishedMaturityControl";
import { RevisionStatusNotice } from "./RevisionStatusNotice";
import { WithdrawRevisionDialog } from "./WithdrawRevisionDialog";

/**
 * Yayındaki ürünü güncelleme ekranı (T-006 · US-1.1.5). Veri çeken sunucu bileşeni; sayfa
 * `<Suspense>` içinde, oturum ve ürün ekibi üyeliği kontrolünden sonra çağırır.
 *  - açık revizyon yok: form yayındaki değerlerle
 *  - taslak revizyon: yayındaki değerler + revizyonun `changes`'i; kaydet ve incelemeye gönder
 *  - incelemede: form kilitli, "Geri çek"
 * Olgunluk seviyesi ve ürün ekibi incelemesiz, hemen yansır; ikisi formun dışındadır.
 */
export async function PublishedProductEditor({ productId }: { productId: string }) {
  const [published, open, rejected, options, links] = await Promise.all([
    getPublishedRevisionValues(productId),
    getOpenRevision(productId),
    getLatestRejectedRevision(productId),
    listProductFormOptions(),
    hasLiveEligibleLink(productId),
  ]);
  if (!published.ok) return <ErrorMessage message={published.error} />;
  if (published.data.kind === "not_found") notFound();
  if (!open.ok) return <ErrorMessage message={open.error} />;
  if (!rejected.ok) return <ErrorMessage message={rejected.error} />;
  if (!options.ok) return <ErrorMessage message={options.error} />;
  if (!links.ok) return <ErrorMessage message={links.error} />;

  const product = published.data.product;
  const revision = open.data;
  const view = getRevisionView(revision);
  const lastRejection = rejected.data?.rejection_reason
    ? { reason: rejected.data.rejection_reason, fields: rejected.data.rejected_fields }
    : null;

  return (
    <>
      <RevisionStatusNotice
        openRevisionStatus={revision?.status ?? null}
        lastRejection={lastRejection}
      />

      {view === "pending" && revision ? (
        <section role="status" className="stack">
          <h2>Güncelleme incelemede</h2>
          <p>
            Program Ekibi karar verene kadar alanlar kilitli; vitrinde yayındaki sürüm görünür.
            Değişiklik yapmak için güncellemeyi geri çekin.
          </p>
          <WithdrawRevisionDialog
            productId={productId}
            revisionId={revision.id}
            action={withdrawRevision}
          />
        </section>
      ) : (
        <p className="muted">
          Değişiklikler kaydedildikten sonra incelemeye gönderilir; onaylanana kadar vitrinde
          yayındaki sürüm görünür.
        </p>
      )}

      {/* key: gönderim (draft → pending) ve geri çekme (pending → yok) formu yeniden kurar; eski
          başarı mesajı ve revizyon sürümü kalmaz. İlk kayıtta key değişmez ("edit"), form
          kurulmaz ve başarı mesajı görünür kalır. */}
      <ProductForm
        key={view === "pending" && revision ? `pending:${revision.id}` : "edit"}
        mode="revision"
        options={options.data}
        newProductId={productId}
        initial={{
          values: toRevisionFormValues(product, revision),
          updatedAt: revision?.updated_at ?? "",
        }}
        revision={{
          actions: { save: saveRevision, submit: submitRevision },
          current: toSavedRevision(revision),
          locked: view === "pending",
        }}
      />

      <PublishedMaturityControl
        productId={productId}
        productUpdatedAt={product.updated_at}
        options={options.data.maturity_levels}
        maturity={product.maturity}
        hasLiveEligibleLink={links.data}
        action={setPublishedMaturity}
      />

      <section className="stack">
        <h2>Ürün ekibi</h2>
        <p className="muted">Ekip değişiklikleri incelemeye gitmez, hemen yansır.</p>
        <p>
          <Link href={`/products/${productId}/team`}>Ürün ekibini yönet</Link>
        </p>
      </section>
    </>
  );
}
