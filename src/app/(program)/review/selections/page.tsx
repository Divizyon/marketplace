import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { SelectionActiveFilters } from "@/features/selection/components/SelectionActiveFilters";
import { SelectionListFilters } from "@/features/selection/components/SelectionListFilters";
import { parseSelectionListQuery } from "@/features/selection/list";
import { buttonClass } from "@/shared/ui/Button";
import { LoadingBlock } from "@/shared/ui/LoadingBlock";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";

export const metadata: Metadata = { title: "Seçkiler", robots: { index: false } };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

const SELECTION_LIST_PENDING =
  "Seçki listesi henüz veritabanına bağlı değil. Seçki tabloları dev'e uygulanınca seçkiler burada listelenecek.";

/**
 * Seçki listesi (T-067 · US-4.1.4): seçki bölümünün giriş sayfası. İnce sayfa (AGENTS.md · Klasör
 * yapısı). Program Ekibi kontrolü review/layout.tsx'te lib/auth ile yapılır. İstek anında çalışır;
 * filtreler adresten okunur (features/selection/list.ts).
 *
 * Veri adımı: divizyon-veri #220 dev'e uygulanıp `npm run db:types` çalışınca
 * `marketplace.list_selections` sunucuda, kullanıcının oturumuyla çağrılır (`p_statuses`,
 * `effectiveRange` → `p_from`/`p_to`, `p_q`, `pageRange` → `p_offset`/`p_limit`); sonuç `splitPage` ile
 * bölünüp `SelectionList` ve `SelectionPagination`'a verilir. O zamana kadar listenin yerinde bilgi
 * kutusu durur; filtreler ve aktif filtreler çalışır.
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
  return (
    <div className={ui.stack}>
      <SelectionListFilters query={query} />
      <SelectionActiveFilters query={query} />
      <Notice tone="info" role="status" title={SELECTION_LIST_PENDING} />
    </div>
  );
}
