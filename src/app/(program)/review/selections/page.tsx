import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SelectionActiveFilters } from "@/features/selection/components/SelectionActiveFilters";
import { SelectionList } from "@/features/selection/components/SelectionList";
import { SelectionListFilters } from "@/features/selection/components/SelectionListFilters";
import { SelectionPagination } from "@/features/selection/components/SelectionPagination";
import {
  hasActiveSelectionFilters,
  parseSelectionListQuery,
  splitPage,
} from "@/features/selection/list";
import { list_selection_page } from "@/features/selection/queries";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Seçkiler", robots: { index: false } };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/**
 * Seçki listesi (T-067 · US-4.1.4): seçki bölümünün giriş sayfası. İnce sayfa (AGENTS.md · Klasör
 * yapısı). Program Ekibi kontrolü review/layout.tsx'te lib/auth ile yapılır. İstek anında çalışır;
 * filtreler adresten okunur (features/selection/list.ts). Liste `list_selections` ile sunucuda,
 * kullanıcının oturumuyla okunur; bir fazla satır `splitPage` ile sonraki sayfa bilgisine çevrilir.
 */
export default function SelectionsPage({ searchParams }: Props) {
  return (
    <section className={ui.stack_loose}>
      <div className={ui.stack}>
        <div className={ui.row}>
          <h1>Seçkiler</h1>
          <Link href="/review/selections/new" className={buttonClass({ variant: "primary" })}>
            Yeni seçki
          </Link>
        </div>
        <p className={ui.lead}>Etkinlikler için hazırlanan seçkileri bul ve düzenle.</p>
      </div>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ searchParams }: Props) {
  await connection();
  const query = parseSelectionListQuery(await searchParams);
  const result = await list_selection_page(query);
  const filters = (
    <>
      <SelectionListFilters query={query} />
      <SelectionActiveFilters query={query} />
    </>
  );
  if (!result.ok) {
    return (
      <div className={ui.stack}>
        {filters}
        <ErrorMessage message={result.error} />
      </div>
    );
  }
  const { items, hasNextPage } = splitPage(result.data);
  return (
    <div className={ui.stack}>
      {filters}
      <SelectionList items={items} query={query} filtered={hasActiveSelectionFilters(query)} />
      <SelectionPagination query={query} hasNextPage={hasNextPage} />
    </div>
  );
}
