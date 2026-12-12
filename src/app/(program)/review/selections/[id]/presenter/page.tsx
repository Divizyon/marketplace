import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PresenterView } from "@/features/selection/components/PresenterView";
import { get_presenter_data } from "@/features/selection/stage-data";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

export const metadata: Metadata = { title: "Sunucu görünümü", robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

/**
 * Sunucu görünümü (US-4.2.4): sahnede "Sunucu Görünümünü Aç" ile ayrı pencerede açılır. Oturum
 * `/review` korumalı yolundan, Program Ekibi yetkisi inceleme layout'undan ve get_presenter_data'dan.
 */
export default function PresenterPage({ params }: Params) {
  return (
    <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const result = await get_presenter_data(id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) notFound();
  return <PresenterView data={result.data} />;
}
