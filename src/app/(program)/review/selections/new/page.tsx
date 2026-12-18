import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { SelectionCreateForm } from "@/features/selection/components/SelectionCreateForm";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Yeni seçki" };

/**
 * Yeni etkinlik seçkisi (T-064 · US-4.1.1). İnce sayfa (AGENTS.md · Klasör yapısı).
 * Program Ekibi kontrolü review/layout.tsx'te lib/auth ile yapılır (AC-4.1.1-01); action ayrıca kontrol eder.
 */
export default function NewSelectionPage() {
  return (
    <section className={ui.stack_loose}>
      <h1>Yeni seçki</h1>
      <p className={ui.lead}>
        Bir etkinlik için seçki oluştur. Seçki taslak olarak açılır; ürünleri sonra eklersin.
      </p>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content />
      </Suspense>
    </section>
  );
}

async function Content() {
  // Seçki id'si istek anında bir kez üretilir; create_selection'a p_id olarak gider (tekrar basışta aynı seçki).
  await connection();
  return <SelectionCreateForm selectionId={crypto.randomUUID()} />;
}
