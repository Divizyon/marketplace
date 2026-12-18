import type { Metadata } from "next";
import { Suspense } from "react";
import { SelectionUnavailable } from "@/features/selection/components/SelectionUnavailable";
import { SelectionProductNotFound } from "@/features/selection/components/SelectionReturnLink";
import { get_return_selection } from "@/features/selection/queries";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";

export const metadata: Metadata = { title: "Seçki", robots: { index: false } };

type Props = {
  searchParams: Promise<{ kind?: string | string[]; selection?: string | string[] }>;
};

/**
 * Kapalı seçkinin ya da vitrinden kalkmış ürünün kısa kodu buraya gelir (`/s/<kod>`).
 * `?kind=product` dışındaki değerler yok sayılır. `&selection=<id>` yalnızca Yayındaki seçkide
 * dönüş bağlantısı ekler (AC-4.3.1-04, T-097); değilse ekran aynı kalır, kimlik sayfaya yazılmaz.
 */
export default function SelectionUnavailablePage({ searchParams }: Props) {
  return (
    <Suspense fallback={<LoadingBlock />}>
      <Content searchParams={searchParams} />
    </Suspense>
  );
}

async function Content({ searchParams }: Props) {
  const { kind, selection: selection_id } = await searchParams;
  if (kind !== "product") return <SelectionUnavailable kind="unavailable" />;
  const selection =
    typeof selection_id === "string" ? await get_return_selection(selection_id) : null;
  if (selection) return <SelectionProductNotFound selection={selection} />;
  return <SelectionUnavailable kind="product" />;
}
