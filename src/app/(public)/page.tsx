import { Suspense, ViewTransition } from "react";
import { connection } from "next/server";
import { HomeCollections } from "@/features/collection/components/HomeCollections";
import { load_home_collections } from "@/features/collection/discovery-queries";
import { ChartShelves, HeroCarousel } from "@/features/showcase/components/ChartShelves";
import { PersonalShelves } from "@/features/showcase/components/PersonalShelves";
import { ProductGrid } from "@/features/showcase/components/ProductGrid";
import { UnitBar } from "@/features/showcase/components/UnitBar";
import { SignedInOnly } from "@/app/_components/session";
import { WelcomeCard } from "@/app/_components/WelcomeCard";
import styles from "./page.module.css";

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };

/**
 * Vitrin (DESIGN.md · Vitrin): koleksiyon hikâye kartları, ilk üç ürünün büyük
 * kartları ve uygulama satırları. Veri okuyan bölüm kendi <Suspense> sınırındadır; iskelet aşağı
 * çekilir, içerik yukarı gelir (View Transition). Filtre ve sıralama adresten okunur.
 */
export default function ShowcasePage({ searchParams }: Props) {
  return (
    <div className={styles.page}>
      {/* Marka sol üstte sabit (kenar çubuğu); sayfa başlığı yalnız ekran okuyucu için. */}
      <h1 className="visually_hidden">Marketplace</h1>
      <WelcomeCard />
      {/* Mobil birim seçimi (T-145); masaüstünde kenar çubuğunda. */}
      <Suspense fallback={null}>
        <UnitBar />
      </Suspense>
      {/* Betik çalışmadığında React akışla gelen vitrin içeriğini kendi taşıyamaz. */}
      <noscript>
        <style>{`
          div[hidden]:has(> [data-showcase-content]) { display: contents !important; }
          body:has([data-showcase-content]) [data-showcase-loading] { display: none; }
        `}</style>
      </noscript>
      <Suspense
        fallback={
          <ViewTransition exit="slide-down" default="none">
            <div className={styles.loading} role="status" aria-busy="true" data-showcase-loading>
              <span className="visually_hidden">Ürünler yükleniyor…</span>
              <div className={styles.skeleton_story} aria-hidden="true" />
              <div className={styles.skeleton_chips} aria-hidden="true">
                {Array.from({ length: 6 }, (_, index) => (
                  <span key={index} />
                ))}
              </div>
              <div className={styles.skeleton_rows} aria-hidden="true">
                {Array.from({ length: 9 }, (_, index) => (
                  <div key={index} className={styles.skeleton_row}>
                    <span className={styles.skeleton_icon} />
                    <span className={styles.skeleton_lines}>
                      <span />
                      <span />
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </ViewTransition>
        }
      >
        <ViewTransition enter="slide-up" default="none">
          <ShowcaseContent searchParams={searchParams} />
        </ViewTransition>
      </Suspense>
    </div>
  );
}

/** Koleksiyonlar (T-130) ürün listesiyle aynı anda okunur; ikisi birlikte görünür. */
async function ShowcaseContent({ searchParams }: Props) {
  // Veritabanı yavaşken build düşmesin: veri build'de değil, istekte okunur.
  await connection();
  const collections = load_home_collections();
  // Liste hata verip koleksiyonları hiç beklemezse reddi sahipsiz kalmasın (grid-actions kalıbı).
  collections.catch(() => undefined);
  return (
    <ProductGrid
      searchParams={searchParams}
      intro={
        <>
          <HomeCollections
            data={collections}
            lead={
              <Suspense fallback={<div className={styles.skeleton_hero} aria-hidden="true" />}>
                <HeroCarousel searchParams={searchParams} />
              </Suspense>
            }
          >
            {/* Kişisel raflar yalnız girişte (T-153). */}
            <Suspense fallback={null}>
              <SignedInOnly>
                <PersonalShelves />
              </SignedInOnly>
            </Suspense>
            <Suspense fallback={null}>
              <ChartShelves searchParams={searchParams} />
            </Suspense>
          </HomeCollections>
        </>
      }
    />
  );
}
