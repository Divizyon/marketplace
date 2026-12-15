import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { CollectionList } from "@/features/collection/components/CollectionList";
import { NEW_COLLECTION_PATH } from "@/features/collection/paths";
import { list_collections } from "@/features/collection/queries";
import { buttonClass } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Koleksiyonlar", robots: { index: false } };

/** Koleksiyonlar (T-125 · US-8.1.1). Program Ekibi kontrolü review/layout.tsx'te ve sorguda. */
export default function CollectionsPage() {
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
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  await connection();
  const collections = await list_collections();
  if (!collections.ok) return <ErrorMessage message={collections.error} />;
  return <CollectionList items={collections.data} />;
}
