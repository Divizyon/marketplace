import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ReviewPreview } from "@/features/review/preview/components/ReviewPreview";
import { getReviewPreview } from "@/features/review/preview/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

/** Önizleme indekslenmez; ürünü herkese açık yapmaz (AC-2.2.1-02). */
export const metadata: Metadata = { title: "İnceleme önizlemesi", robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

/**
 * İnceleme önizlemesi — US-2.2.1. `id` = `products.id`. Yetki (yalnızca Program Ekibi) ve veri
 * okuma feature'dadır (getReviewPreview → requireProgramTeam). İstek anında çalışır.
 */
export default function ReviewPreviewPage({ params }: Params) {
  return (
    <Suspense fallback={<p className="muted">Yükleniyor…</p>}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const result = await getReviewPreview(id);

  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (result.data.kind === "not_found") notFound();
  return <ReviewPreview preview={result.data.preview} />;
}
