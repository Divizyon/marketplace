import { Suspense } from "react";
import { ProductGrid } from "@/features/showcase/components/ProductGrid";

/**
 * SAYFA KALIBI: app/ incedir — yalnızca route, layout, metadata (AGENTS.md · Klasör yapısı).
 * İş mantığı ve veri çekme feature'dadır. Veri okuyan bileşen kendi <Suspense> sınırındadır.
 * Build sırasında veri çekilmez: ProductGrid istek anında çalışır (AGENTS.md · Mimari ve güvenlik).
 * Filtre ve sıralama adresten okunur; searchParams Promise olarak Suspense içine iletilir (B-06).
 */
export default function ShowcasePage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  return (
    <section className="stack">
      <h1>Vitrin</h1>
      {/* Betik çalışmadığında React akışla gelen vitrin içeriğini kendi taşıyamaz. */}
      <noscript>
        <style>{`
          div[hidden]:has(> [data-showcase-content]) { display: contents !important; }
          body:has([data-showcase-content]) [data-showcase-loading] { display: none; }
        `}</style>
      </noscript>
      <Suspense
        fallback={
          <p className="muted" role="status" data-showcase-loading>
            Ürünler yükleniyor…
          </p>
        }
      >
        <ProductGrid searchParams={searchParams} />
      </Suspense>
    </section>
  );
}
