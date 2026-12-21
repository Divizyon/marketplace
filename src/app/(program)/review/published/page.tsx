import type { Metadata } from "next";
import { Suspense } from "react";
import { ArchiveJump } from "@/features/review/components/archive_jump";
import { ArchivedProducts } from "@/features/review/components/archived_products";
import { parsePage } from "@/features/review/pagination";
import { PublishedProducts } from "@/features/review/components/published_products";
import { ReviewPageHeader } from "@/features/review/components/ReviewPageHeader";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { parseSearch } from "@/shared/ui/list-search";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yayındaki ürünler" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

/**
 * İki bölüm, tek sayfa: Yayındaki (`?q=`) ve Arşivlenmiş (`?aq=`). Her bölümün kendi araması vardır;
 * ikisi de adreste durur ve birbirini korur.
 */
export default function PublishedProductsPage({ searchParams }: Props) {
  return (
    <section className={ui.stack_loose}>
      <ReviewPageHeader
        title="Yayındaki ürünler"
        description="Vitrindeki ürünleri yayından kaldır ya da arşivle; arşivdekileri yeniden yayına al."
      />
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <ArchiveJump />
      </Suspense>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Sections searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Sections({ searchParams }: Props) {
  const raw = await searchParams;
  const q = parseSearch(raw.q);
  const aq = parseSearch(raw.aq);
  const p = parsePage(raw.p);
  const ap = parsePage(raw.ap);
  return (
    <>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <PublishedProducts q={q} aq={aq} p={p} ap={ap} />
      </Suspense>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <ArchivedProducts q={q} aq={aq} p={p} ap={ap} />
      </Suspense>
    </>
  );
}
