import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SelectionDetail } from "@/features/selection/components/SelectionDetail";
import { SelectionStats } from "@/features/selection/components/SelectionStats";
import { StartPresentation } from "@/features/selection/components/StartPresentation";
import { normalizeSelectionSearch } from "@/features/selection/list";
import {
  get_selection_detail,
  list_candidates,
  list_selection_items,
} from "@/features/selection/queries";
import { isUuid } from "@/features/selection/schemas";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Seçki", robots: { index: false } };

type Props = {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
};

/**
 * Seçki detay ve düzenleme ekranı (T-066 · US-4.1.3). İnce sayfa (AGENTS.md · Klasör yapısı); T-064
 * oluşturma sonrası buraya (`selectionPath`) yönlendirir. Program Ekibi kontrolü review/layout.tsx'te
 * lib/auth ile yapılır; okumalar ve action'lar ayrıca kontrol eder. İstek anında çalışır.
 *
 * Seçki (`get_selection`), ürünleri (`list_selection_products`, `unpublished` işaretiyle) ve ürün
 * ekleme listesi (`list_selection_candidates`, adresteki `q` ile) sunucuda okunur; seçki yoksa 404.
 */
export default function SelectionPage({ params, searchParams }: Props) {
  return (
    <section className={ui.stack_loose}>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content params={params} searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ params, searchParams }: Props) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const raw = (await searchParams).q;
  const query = normalizeSelectionSearch(Array.isArray(raw) ? raw[0] : raw);

  const selection = await get_selection_detail(id);
  if (!selection.ok) return <LoadFailed message={selection.error} />;
  if (!selection.data) notFound();

  const [items, candidates] = await Promise.all([list_selection_items(id), list_candidates(query)]);
  if (!items.ok) return <LoadFailed message={items.error} />;
  if (!candidates.ok) return <LoadFailed message={candidates.error} />;

  const detail = (
    <SelectionDetail
      selection={selection.data}
      items={items.data}
      candidates={candidates.data}
      query={query}
    />
  );
  // Sunum (T-073) ve erişim istatistikleri (T-078): ayrı blok, okunan seçki ve ürünlerden.
  return (
    <>
      {detail}
      <StartPresentation selection={selection.data} items={items.data} />
      <Suspense fallback={<LoadingBlock label="İstatistikler yükleniyor…" />}>
        <SelectionStats selection_id={id} />
      </Suspense>
    </>
  );
}

function LoadFailed({ message }: { message: string }) {
  return (
    <>
      <h1>Seçki</h1>
      <ErrorMessage message={message} />
    </>
  );
}
