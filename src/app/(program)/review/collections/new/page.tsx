import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { CollectionForm } from "@/features/collection/components/CollectionForm";
import { list_source_options } from "@/features/collection/queries";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yeni koleksiyon", robots: { index: false } };

/** Yeni koleksiyon (T-125 · AC-8.1.1-01). Program Ekibi kontrolü review/layout.tsx'te ve action'da. */
export default function NewCollectionPage() {
  return (
    <section className={ui.stack_loose}>
      <h1>Yeni koleksiyon</h1>
      <p className={ui.lead}>Koleksiyon taslak olarak açılır; ziyaretçiler henüz görmez.</p>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  await connection();
  const sources = await list_source_options();
  if (!sources.ok) return <ErrorMessage message={sources.error} />;
  return <CollectionForm mode="create" form_key={crypto.randomUUID()} {...sources.data} />;
}
