import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { SelectionActivityLog } from "@/features/selection/components/SelectionActivityLog";
import { SelectionDetail } from "@/features/selection/components/SelectionDetail";
import { SelectionStats } from "@/features/selection/components/SelectionStats";
import { StartPresentation } from "@/features/selection/components/StartPresentation";
import { normalizeSelectionSearch } from "@/features/selection/list";
import { COPY_SKIPPED_PARAM, SAME_TITLE_PARAM } from "@/features/selection/types";
import { parseSameTitleFlag, parseSkippedCount } from "@/features/selection/warnings";
import {
  get_selection_detail,
  get_selection_share_link,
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
 * Yayında seçkide paylaşım bağlantısı ve QR'ı da okunur (T-068 · AC-4.1.5-02).
 * Kopyalama (T-070): kopyanın id'si istek anında bir kez üretilir (T-064 kalıbı, çift kayıt engeli);
 * kopyadan sonra gelinen adresteki `skipped` alınmayan ürün sayısıdır (AC-4.1.7-02).
 * Oluşturmadan sonra gelinen adresteki `same_title=1` aynı başlık uyarısıdır (T-064 · AC-4.1.1-03).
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
  const search = await searchParams;
  const raw = search.q;
  const query = normalizeSelectionSearch(Array.isArray(raw) ? raw[0] : raw);
  const rawSkipped = search[COPY_SKIPPED_PARAM];
  const skippedCount = parseSkippedCount(Array.isArray(rawSkipped) ? rawSkipped[0] : rawSkipped);
  const sameTitle = parseSameTitleFlag(search[SAME_TITLE_PARAM]);

  const selection = await get_selection_detail(id);
  if (!selection.ok) return <LoadFailed message={selection.error} />;
  if (!selection.data) notFound();

  const [items, candidates, share] = await Promise.all([
    list_selection_items(id),
    list_candidates(query),
    selection.data.status === "published" ? get_selection_share_link(id) : null,
  ]);
  if (!items.ok) return <LoadFailed message={items.error} />;
  if (!candidates.ok) return <LoadFailed message={candidates.error} />;

  const detail = (
    <SelectionDetail
      selection={selection.data}
      items={items.data}
      candidates={candidates.data}
      query={query}
      share={share}
      copyId={crypto.randomUUID()}
      skippedCount={skippedCount}
      sameTitle={sameTitle}
    />
  );
  // Sunum (T-073), erişim istatistikleri (T-078) ve işlem geçmişi (T-068 · AC-4.1.5-05): ayrı bloklar.
  return (
    <>
      {detail}
      <StartPresentation selection={selection.data} items={items.data} />
      <Suspense fallback={<LoadingBlock label="İstatistikler yükleniyor…" />}>
        <SelectionStats selection_id={id} />
      </Suspense>
      <Suspense fallback={<LoadingBlock label="İşlem geçmişi yükleniyor…" />}>
        <SelectionActivityLog selection_id={id} />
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
