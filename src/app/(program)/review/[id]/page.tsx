import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cache, Suspense } from "react";
import { set_product_past_period, set_product_period } from "@/features/review/actions";
import { loadMoreReviewProductActivity } from "@/features/review/activity-actions";
import { set_editors_pick } from "@/features/review/editors_pick/actions";
import { EditorsPickForm } from "@/features/review/editors_pick/components/editors_pick_form";
import { get_editors_pick } from "@/features/review/editors_pick/queries";
import { PastPeriodForm } from "@/features/review/components/past_period_form";
import { ReviewPreview } from "@/features/review/preview/components/ReviewPreview";
import { ProductPeriodForm } from "@/features/review/product_period/components/product_period_form";
import { get_product_period_assignment } from "@/features/review/product_period/queries";
import { getReviewPreview } from "@/features/review/preview/queries";
import { ResubmissionNotice } from "@/features/review/republish/components/ResubmissionNotice";
import { get_resubmission_info } from "@/features/review/republish/queries";
import { isProgramTeam } from "@/lib/auth/permissions";
import { createClient } from "@/lib/supabase/server";
import { ProductChangeHistory } from "@/shared/activity-log/ProductChangeHistory";
import { loadProductActivityLogPage } from "@/shared/activity-log/queries";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import ui from "@/shared/ui/layout.module.css";

/** Önizleme indekslenmez; ürünü herkese açık yapmaz (AC-2.2.1-02). */
const METADATA: Metadata = { title: "İnceleme önizlemesi", robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

// generateMetadata ile Content aynı istekte aynı sonucu paylaşır; önizleme sorgusu bir kez çalışır.
const loadPreview = cache(getReviewPreview);

/**
 * Ürün bulunamazsa notFound() başlık gönderilmeden burada da çağrılır; yoksa 404'te sekme başlığı
 * "İnceleme önizlemesi" kalır (T-005 · TS-F1.1-051). Program Ekibi olmayan kullanıcıya layout
 * yetki mesajını gösterir; getReviewPreview onun için fırlatacağından önce yetki sorulur.
 */
export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { id } = await params;
  if (!(await isProgramTeam())) return METADATA;
  const result = await loadPreview(id);
  if (result.ok && result.data.kind === "not_found") notFound();
  return METADATA;
}

/**
 * İnceleme önizlemesi — US-2.2.1. `id` = `products.id`. Yetki (yalnızca Program Ekibi) ve veri
 * okuma feature'dadır (getReviewPreview → requireProgramTeam). İstek anında çalışır.
 */
export default function ReviewPreviewPage({ params }: Params) {
  return (
    <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const result = await loadPreview(id);

  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();
  const { preview } = result.data;
  const resubmission =
    preview.product.status === "pending_review"
      ? await get_resubmission_info(preview.product.id)
      : null;

  return (
    <div className={ui.stack_loose}>
      <ReviewPreview
        preview={preview}
        notice={resubmission?.ok ? <ResubmissionNotice info={resubmission.data} /> : null}
        settings={
          <>
            <Suspense fallback={<LoadingBlock label="Geçmiş dönem işareti yükleniyor…" />}>
              <PastPeriod productId={preview.product.id} />
            </Suspense>
            <Suspense fallback={<LoadingBlock label="Dönem yükleniyor…" />}>
              <ProductPeriod productId={preview.product.id} />
            </Suspense>
            {preview.product.status === "published" ? (
              <Suspense fallback={<LoadingBlock label="Editörün seçimi yükleniyor…" />}>
                <EditorsPick productId={preview.product.id} />
              </Suspense>
            ) : null}
          </>
        }
      />
      <Suspense fallback={<LoadingBlock label="İşlem geçmişi yükleniyor…" />}>
        <ProductActivityHistory productId={preview.product.id} />
      </Suspense>
    </div>
  );
}

async function PastPeriod({ productId }: { productId: string }) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .schema("marketplace")
    .rpc("get_product_past_period", { p_product_id: productId })
    .maybeSingle();

  if (error) {
    console.error("[review] geçmiş dönem işareti okuma:", error.message);
    return <ErrorMessage message="Geçmiş dönem işareti şu an okunamıyor." />;
  }
  if (!data) return null;

  return (
    <PastPeriodForm
      isMarked={data.is_marked}
      publishedBeforeProgram={data.published_before_program}
      action={set_product_past_period.bind(null, productId, data.is_marked)}
    />
  );
}

/** Ürünün dönemi (T-092 · AC-6.3.1-03): Program Ekibi incelemesiz değiştirir ya da boşaltır. */
async function ProductPeriod({ productId }: { productId: string }) {
  const result = await get_product_period_assignment(productId);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) return null;
  const { period_id, updated_at, periods } = result.data;

  return (
    <ProductPeriodForm
      periodId={period_id}
      periods={periods}
      action={set_product_period.bind(null, productId, updated_at)}
    />
  );
}

/** Editörün seçimi (T-137): yalnız Yayında üründe; Program Ekibi ana sayfanın en üstüne alır. */
async function EditorsPick({ productId }: { productId: string }) {
  const result = await get_editors_pick(productId);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  return <EditorsPickForm isPick={result.data} action={set_editors_pick.bind(null, productId)} />;
}

/** Ürün işlem geçmişi (CU-z8r3fed2vj): Program Ekibi tam geçmişi görür, sayfalama "Daha fazla" ile. */
async function ProductActivityHistory({ productId }: { productId: string }) {
  const result = await loadProductActivityLogPage(productId);
  if (!result.ok) return <ErrorMessage message={result.error} />;

  return (
    <ProductChangeHistory
      initial_page={result.data}
      load_more={loadMoreReviewProductActivity.bind(null, productId)}
    />
  );
}
