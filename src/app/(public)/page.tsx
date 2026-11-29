import { Suspense } from "react";
import { ProductGrid } from "@/features/showcase/components/ProductGrid";

/**
 * SAYFA KALIBI: app/ incedir — yalnızca route, layout, metadata (AGENTS.md §3).
 * İş mantığı ve veri çekme feature'dadır. Veri okuyan bileşen kendi <Suspense> sınırındadır.
 * Build sırasında veri çekilmez: ProductGrid istek anında çalışır (AGENTS.md §5).
 */
export default function ShowcasePage() {
  return (
    <section className="stack">
      <h1>Vitrin</h1>
      <Suspense fallback={<p className="muted">Ürünler yükleniyor…</p>}>
        <ProductGrid />
      </Suspense>
    </section>
  );
}
