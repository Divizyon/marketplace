import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense, type ReactNode } from "react";
import { loadMoreProductActivity } from "@/features/product-submission/activity-actions";
import { LockedNotice } from "@/features/product-submission/components/LockedNotice";
import { ProductEditPanel } from "@/features/product-submission/components/ProductEditPanel";
import { ProductStatusBar } from "@/features/product-submission/components/ProductStatusBar";
import { PublishedProductEditor } from "@/features/product-submission/components/PublishedProductEditor";
import { deleteDraftProduct } from "@/features/product-submission/delete-actions";
import { getEditMode } from "@/features/product-submission/edit-rules";
import { listProductImages } from "@/features/product-submission/image-queries";
import { listProductLinks } from "@/features/product-submission/links-queries";
import { SubmissionNotice } from "@/features/product-submission/components/SubmissionNotice";
import { WithdrawSubmissionForm } from "@/features/product-submission/components/WithdrawSubmissionForm";
import {
  submitProduct,
  withdrawSubmission,
} from "@/features/product-submission/submission-actions";
import {
  parseSubmissionNotice,
  SUBMISSION_NOTICE_PARAM,
} from "@/features/product-submission/submission-notices";
import { getTeamSummary } from "@/features/product-submission/submission-queries";
import { FORM_ANCHOR } from "@/features/product-submission/status-bar";
import {
  getProductForEdit,
  getProductPeriod,
  getProductPlatforms,
  getProductTechnologies,
  getProductVideoUrl,
  hasLiveEligibleLink,
  listProductFormOptions,
} from "@/features/product-submission/queries";
import {
  isProductMember,
  isProductOwner,
  PRODUCT_MEMBERSHIP_REQUIRED,
} from "@/lib/auth/permissions";
import { requireUser } from "@/lib/auth/session";
import { ProductChangeHistory } from "@/shared/activity-log/ProductChangeHistory";
import { loadProductActivityLogPage } from "@/shared/activity-log/queries";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import layout from "@/shared/ui/layout.module.css";

type Params = {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

const EDIT_TITLE = "Ürünü düzenle";

// generateMetadata ile Content aynı istekte aynı sonucu paylaşır; sorgular bir kez çalışır.
const loadUser = cache(requireUser);
const loadMembership = cache(isProductMember);
const loadProduct = cache(getProductForEdit);

/**
 * Content Suspense içinde çalıştığı için sekme başlığı ondan önce gönderilir; ürün bulunamazsa
 * (silinmiş ya da yok) notFound() burada da çağrılır, yoksa 404'te başlık "Ürünü düzenle" kalır
 * (T-005 · TS-F1.1-051). Kontrol sırası Content ile aynıdır: oturum, üyelik, ürün.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  await loadUser(`/products/${id}`);
  if (!(await loadMembership(id))) return { title: EDIT_TITLE };
  const result = await loadProduct(id);
  if (result.ok && result.data.kind === "not_found") notFound();
  return { title: EDIT_TITLE };
}

export default function EditProductPage({ params, searchParams }: Params) {
  return (
    <section className={layout.stack_loose}>
      {/* Başlık ürünün durumuna göre değişir; Content içinde. Yüklenirken genel başlık gösterilir,
          böylece sayfada her durumda tam bir h1 olur. */}
      <Suspense
        fallback={
          <>
            <h1>{EDIT_TITLE}</h1>
            <LoadingBlock label="Yükleniyor…" />
          </>
        }
      >
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ params, searchParams }: Params) {
  const { id } = await params;
  // Gönderim ve geri çekme sonrası bilgi (T-014); action ?notice= ile yönlendirir.
  const notice = parseSubmissionNotice((await searchParams)[SUBMISSION_NOTICE_PARAM]);
  const user = await loadUser(`/products/${id}`);
  // Üyelik kontrolü lib/auth'ta (AC-1.1.2-02); saveDraft kaydederken ayrıca kontrol eder.
  if (!(await loadMembership(id))) {
    return (
      <>
        <h1>{EDIT_TITLE}</h1>
        <ErrorMessage message={PRODUCT_MEMBERSHIP_REQUIRED} />
      </>
    );
  }

  // Başlık ürünün durumuna göre değişir (yayındaki ürün: "Yayındaki ürünü güncelle"). Durum
  // çubuğu her modda başlığın altında görünür (T-022, T-023). İşlem geçmişi ürün yüklendiğinde
  // tüm modlarda (taslak, incelemede, yayında, arşiv, E6 dahil) sayfanın altında gösterilir.
  const titled = (title: string, content: ReactNode, showHistory = false) => (
    <>
      <h1>{title}</h1>
      <Suspense fallback={<LoadingBlock label="Durum yükleniyor…" />}>
        <ProductStatusBar productId={id} />
      </Suspense>
      <SubmissionNotice notice={notice} />
      {content}
      {showHistory ? (
        <Suspense fallback={<LoadingBlock label="İşlem geçmişi yükleniyor…" />}>
          <ProductActivityHistory productId={id} />
        </Suspense>
      ) : null}
    </>
  );

  const result = await loadProduct(id);
  if (!result.ok) return titled(EDIT_TITLE, <ErrorMessage message={result.error} />);
  if (result.data.kind === "not_found") notFound();

  const { product } = result.data;
  const mode = getEditMode(product.status);
  // Yayındaki ürün: değişiklikler revizyon olarak kaydedilir (T-006 · US-1.1.5).
  if (mode === "revision") {
    return titled(
      "Yayındaki ürünü güncelle",
      <PublishedProductEditor productId={product.id} />,
      true,
    );
  }
  if (mode !== "open") {
    return titled(
      EDIT_TITLE,
      <LockedNotice mode={mode}>
        {/* İncelemedeki ürün: ürün ekibindeki herkes başvuruyu geri çekebilir (AC-1.5.2-05). */}
        {product.status === "pending_review" ? (
          <WithdrawSubmissionForm
            productId={product.id}
            updatedAt={product.updated_at}
            action={withdrawSubmission}
          />
        ) : null}
      </LockedNotice>,
      true,
    );
  }

  // Sözlükler, ürünün teknolojileri, "Yayında" olgunluğu için bağlantı bilgisi ve "Sil" düğmesinin
  // görünürlüğü için sahiplik birlikte okunur (silme yetkisi deleteDraftProduct'ta ayrıca denetlenir).
  // Görsellerin imzalı URL'leri üyelik kontrolünden sonra üretilir (ADR v8 §4.3 · önizlemede yetki).
  // Kontrol listesi (T-013) için kayıtlı bağlantılar (kontrol sonucuyla) ve ekip özeti (üye ve
  // rolü seçilmemiş üye sayısı). Bu ikisi ve görseller okunamazsa form açık kalır, gönderim kapanır.
  // Dönem (T-092) salt okunurdur; okunamazsa alan hata metni gösterir, form açık kalır.
  // Kayıtlı tanıtım videosu (T-157): Yeni Medya ve Animasyon'da bağlantı maddesini karşılar.
  const [
    options,
    technologies,
    platforms,
    links,
    isOwner,
    images,
    productLinks,
    team,
    period,
    video,
  ] = await Promise.all([
    listProductFormOptions(),
    getProductTechnologies(id),
    getProductPlatforms(id, product.platform),
    hasLiveEligibleLink(id),
    isProductOwner(id),
    listProductImages(id),
    listProductLinks(id),
    getTeamSummary(id),
    getProductPeriod(id),
    getProductVideoUrl(id),
  ]);
  if (!options.ok) return titled(EDIT_TITLE, <ErrorMessage message={options.error} />);
  if (!technologies.ok) return titled(EDIT_TITLE, <ErrorMessage message={technologies.error} />);
  if (!platforms.ok) return titled(EDIT_TITLE, <ErrorMessage message={platforms.error} />);
  if (!links.ok) return titled(EDIT_TITLE, <ErrorMessage message={links.error} />);
  if (!video.ok) return titled(EDIT_TITLE, <ErrorMessage message={video.error} />);
  // Geri çevrilmiş taslakta işaretli alanlar formda kırmızı görünür (AC-1.5.2-04).
  const markedFields = product.rejection_reason?.trim() ? (product.rejected_fields ?? []) : [];

  return titled(
    EDIT_TITLE,
    // Çapa: "Düzenleyip Tekrar Gönder" bağlantısı buraya götürür (AC-2.4.2-02).
    <div id={FORM_ANCHOR} className={layout.stack_loose}>
      <ProductEditPanel
        // Sürüm değişince (gönderim çakışması sonrası yeniden okuma) panel güncel veriyle açılır.
        key={`${product.id}:${product.updated_at}`}
        productId={product.id}
        draft_owner_id={user.id}
        status={product.status}
        isOwner={isOwner}
        options={options.data}
        hasLiveEligibleLink={links.data}
        videoUrl={video.data}
        period={period}
        images={images}
        links={productLinks}
        team={team}
        markedFields={markedFields}
        deleteAction={deleteDraftProduct}
        submitAction={submitProduct}
        initial={{
          updatedAt: product.updated_at,
          values: {
            name: product.name,
            summary: product.summary,
            description: product.description,
            category: product.category,
            platforms: platforms.data,
            source: product.source,
            sprint_id: product.sprint_id,
            slug: product.slug,
            partner_id: product.partner_id,
            technologies: technologies.data,
            maturity: product.maturity,
            support_email: product.support_email,
          },
        }}
      />
    </div>,
    true,
  );
}

/** Ekip ürün sayfasında salt okunur işlem geçmişi (CU-z8r3fed2vj). */
async function ProductActivityHistory({ productId }: { productId: string }) {
  const result = await loadProductActivityLogPage(productId);
  if (!result.ok) return <ErrorMessage message={result.error} />;

  return (
    <ProductChangeHistory
      initial_page={result.data}
      load_more={loadMoreProductActivity.bind(null, productId)}
    />
  );
}
