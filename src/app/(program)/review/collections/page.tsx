import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { Pager } from "@/features/review/components/pager";
import { PAGE_SIZE, paginate, parsePage } from "@/features/review/pagination";
import { CollectionList } from "@/features/collection/components/CollectionList";
import { CollectionListFilters } from "@/features/collection/components/CollectionListFilters";
import { has_list_filter, list_href, parse_list_filter } from "@/features/collection/list";
import { list_collections } from "@/features/collection/list-queries";
import { NEW_COLLECTION_PATH } from "@/features/collection/paths";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Koleksiyonlar", robots: { index: false } };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/**
 * Koleksiyonlar (T-125, T-128 · AC-8.1.4-04). Filtreler adresten okunur. Program Ekibi kontrolü
 * review/layout.tsx'te, yönetim sorgularında (`requireProgramTeam`) ve veritabanında (RLS).
 */
export default function CollectionsPage({ searchParams }: Props) {
  return (
    <section className={ui.stack_loose}>
      <div className={ui.stack}>
        <div className={ui.row}>
          <h1>Koleksiyonlar</h1>
          <Link href={NEW_COLLECTION_PATH} className={buttonClass({ variant: "primary" })}>
            Yeni koleksiyon
          </Link>
        </div>
        <p className={ui.lead}>Ürünleri bir tema, sprint ya da dönem altında grupla.</p>
      </div>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ searchParams }: Props) {
  await connection();
  const raw = await searchParams;
  const filter = parse_list_filter(raw);
  const collections = await list_collections(filter);
  const paged = paginate(collections.ok ? collections.data : [], parsePage(raw.page));
  // Sayfa bağlantıları durum, tür ve aramayı korur (çoklu değerler list_href'ten gelir).
  const page_href = (next: number) => {
    const params = new URLSearchParams(list_href(filter).split("?")[1] ?? "");
    if (next > 1) params.set("page", String(next));
    return `/review/collections${params.size ? `?${params}` : ""}`;
  };
  return (
    <div className={ui.stack}>
      <CollectionListFilters filter={filter} />
      {collections.ok ? (
        <>
          <CollectionList items={paged.items} filtered={has_list_filter(filter)} q={filter.q} />
          <Pager
            page={paged.page}
            total={paged.total}
            page_size={PAGE_SIZE}
            label="Koleksiyonlar sayfaları"
            href={page_href}
          />
        </>
      ) : (
        <ErrorMessage message={collections.error} />
      )}
    </div>
  );
}
