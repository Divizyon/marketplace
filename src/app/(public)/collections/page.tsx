import type { Metadata } from "next";
import { Suspense } from "react";
import { DiscoveryList } from "@/features/collection/components/DiscoveryList";
import { parse_discovery_page } from "@/features/collection/discovery-paths";
import { list_discovery_page } from "@/features/collection/discovery-queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "Koleksiyonlar",
  description: "021 x Divizyon ürünlerinden derlenen koleksiyonlar.",
};

type Props = { searchParams: Promise<{ page?: string | string[] }> };

/** "Tümünü gör" (T-130 · AC-8.2.2-02): yayındaki bütün koleksiyonlar, oturumsuz. */
export default function CollectionsPage({ searchParams }: Props) {
  return (
    <section className={styles.page}>
      <header className={styles.header}>
        <h1>Koleksiyonlar</h1>
        <p className={styles.lead}>021 x Divizyon ürünlerinden derlenen koleksiyonlar.</p>
      </header>
      <Suspense fallback={<LoadingBlock label="Koleksiyonlar yükleniyor…" />}>
        <Content searchParams={searchParams} />
      </Suspense>
    </section>
  );
}

async function Content({ searchParams }: Props) {
  const page = parse_discovery_page((await searchParams).page);
  const result = await list_discovery_page(page);
  if (!result.ok) return <ErrorMessage message={result.error} />;
  return <DiscoveryList items={result.data.items} page={page} has_next={result.data.has_next} />;
}
