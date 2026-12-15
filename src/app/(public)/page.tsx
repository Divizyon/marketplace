import { Suspense } from "react";
import { HomeCollections } from "@/features/collection/components/HomeCollections";
import { load_home_collections } from "@/features/collection/discovery-queries";
import { ProductGrid } from "@/features/showcase/components/ProductGrid";
import layout from "@/shared/ui/layout.module.css";
import styles from "./page.module.css";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/**
 * SAYFA KALIBI: app/ incedir — yalnızca route, layout, metadata (AGENTS.md · Klasör yapısı).
 * İş mantığı ve veri çekme feature'dadır. Veri okuyan bileşen kendi <Suspense> sınırındadır.
 * Build sırasında veri çekilmez: ProductGrid istek anında çalışır (AGENTS.md · Mimari ve güvenlik).
 * Filtre ve sıralama adresten okunur; searchParams Promise olarak Suspense içine iletilir (B-06).
 */
export default function ShowcasePage({ searchParams }: Props) {
  return (
    <div className={layout.stack_loose}>
      {/* Hero yalnızca masaüstünde; mobilde sayfa doğrudan ürünlerle açılır (DESIGN.md · Kırılma noktası). */}
      <header className={styles.hero}>
        <h1>Vitrin</h1>
        <p className={layout.lead}>021 x Divizyon ürün vitrini</p>
      </header>
      {/* Betik çalışmadığında React akışla gelen vitrin içeriğini kendi taşıyamaz. */}
      <noscript>
        <style>{`
          div[hidden]:has(> [data-showcase-content]) { display: contents !important; }
          body:has([data-showcase-content]) [data-showcase-loading] { display: none; }
        `}</style>
      </noscript>
      <Suspense
        fallback={
          <div className={styles.loading} role="status" aria-busy="true" data-showcase-loading>
            <span className="visually_hidden">Ürünler yükleniyor…</span>
            <div className={styles.skeleton_bar} aria-hidden="true" />
            <div className={styles.skeleton_grid} aria-hidden="true">
              {Array.from({ length: 8 }, (_, index) => (
                <div key={index} className={styles.skeleton_card} />
              ))}
            </div>
          </div>
        }
      >
        <ShowcaseContent searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

/** Koleksiyonlar (T-130) ürün listesiyle aynı anda okunur; ikisi birlikte görünür. */
function ShowcaseContent({ searchParams }: Props) {
  const collections = load_home_collections();
  // Liste hata verip koleksiyonları hiç beklemezse reddi sahipsiz kalmasın (grid-actions kalıbı).
  collections.catch(() => undefined);
  return <ProductGrid searchParams={searchParams} intro={<HomeCollections data={collections} />} />;
}
