import type { Metadata } from "next";
import { Suspense } from "react";
import { LiveSelection } from "@/features/selection/components/LiveSelection";
import { SelectionUnavailable } from "@/features/selection/components/SelectionUnavailable";
import { get_selection_viewer, to_viewer_view } from "@/features/selection/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

type Params = { params: Promise<{ id: string }> };

// Etkinliğe özel sayfa; arama motorlarına kapalı.
export const metadata: Metadata = { title: "Seçki", robots: { index: false } };

/** Seçkiyi telefondan canlı takip (US-4.3.2). Oturumsuz; ilk durum sunucuda çizilir, sonra yoklanır. */
export default function SelectionPage({ params }: Params) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <Content params={params} />
    </Suspense>
  );
}

async function Content({ params }: Params) {
  const { id } = await params;
  const result = await get_selection_viewer(id);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  const viewer = result.data;
  if (!viewer) return <SelectionUnavailable kind="not_found" />;
  if (viewer.availability === "closed") return <SelectionUnavailable kind="unavailable" />;
  return (
    <LiveSelection
      selection_id={id}
      selection={{ title: viewer.title, event_date: viewer.event_date }}
      initial={{ version: viewer.version, view: await to_viewer_view(viewer) }}
    />
  );
}
