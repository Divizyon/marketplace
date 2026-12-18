import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { PresentationStage } from "@/features/selection/components/PresentationStage";
import { get_stage_data } from "@/features/selection/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Notice } from "@/shared/ui/Notice";

export const metadata: Metadata = { title: "Sunum", robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

/**
 * Sahne ekranı (US-4.2.1, US-4.2.2). Oturum `/review` korumalı yolundan, Program Ekibi yetkisi
 * inceleme layout'undan ve get_stage_data'dan gelir. "Sunumu Başlat" butonu seçki detayına
 * (T-066) eklenene kadar bu adres doğrudan açılır.
 */
export default function PresentPage({ params }: Params) {
  return (
    <Suspense fallback={<LoadingBlock label="Sunum hazırlanıyor…" />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const result = await get_stage_data(id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  if (!result.data) notFound();
  if (result.data.blocked_reason) {
    return (
      <Notice tone="info" title="Sunum başlatılamıyor">
        {result.data.blocked_reason}
      </Notice>
    );
  }
  return <PresentationStage data={result.data} />;
}
