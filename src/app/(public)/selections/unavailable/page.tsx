import type { Metadata } from "next";
import { Suspense } from "react";
import { SelectionUnavailable } from "@/features/selection/components/SelectionUnavailable";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

export const metadata: Metadata = { title: "Seçki", robots: { index: false } };

type Props = { searchParams: Promise<{ kind?: string | string[] }> };

/**
 * Kapalı seçkinin ya da vitrinden kalkmış ürünün kısa kodu buraya gelir (`/s/<kod>`): çözümleyici bu
 * kodlarda seçki kimliği döndürmez. `?kind=product` dışındaki değerler yok sayılır.
 */
export default function SelectionUnavailablePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const { kind } = await searchParams;
  return <SelectionUnavailable kind={kind === "product" ? "product" : "unavailable"} />;
}
