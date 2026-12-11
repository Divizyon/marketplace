import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { isUuid } from "@/features/selection/schemas";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Seçki", robots: { index: false } };

type Params = { params: Promise<{ id: string }> };

const SELECTION_DATA_PENDING =
  "Seçki verisi henüz veritabanına bağlı değil. Seçki tabloları dev'e uygulanınca bu ekran açılacak.";

/**
 * Seçki detay ve düzenleme ekranı (T-066 · US-4.1.3). İnce sayfa (AGENTS.md · Klasör yapısı); T-064
 * oluşturma sonrası buraya (`selectionPath`) yönlendirir. Program Ekibi kontrolü review/layout.tsx'te
 * lib/auth ile yapılır; action'lar ayrıca kontrol eder. İstek anında çalışır.
 *
 * Veri adımı: seçki tabloları (divizyon-veri #220) dev'e uygulanıp `npm run db:types` çalışınca seçki,
 * ürünleri (yayımlanmış güncel sürüm, `unpublished` işaretiyle) ve son düzenleyen sunucuda okunup
 * `SelectionDetail`'e verilir; seçki yoksa `notFound()`. O zamana kadar ekran bilgi kutusu gösterir.
 */
export default function SelectionPage({ params }: Params) {
  return (
    <section className={ui.stack_loose}>
      <Suspense fallback={<LoadingBlock label="Yükleniyor…" />}>
        <Content params={params} />
      </Suspense>
    </section>
  );
}

async function Content({ params }: Params) {
  await connection();
  const { id } = await params;
  if (!isUuid(id)) notFound();
  return (
    <>
      <h1>Seçki</h1>
      <Notice tone="info" role="status" title={SELECTION_DATA_PENDING} />
    </>
  );
}
