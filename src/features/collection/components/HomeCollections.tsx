import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { buttonClass } from "@/shared/ui/Button";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import { DISCOVERY_PATH } from "../discovery-paths";
import type {
  CountedCollection,
  FeaturedCollectionData,
  HomeCollectionsData,
} from "../discovery-queries";
import { AreaCollections } from "./AreaCollections";
import { CollectionCard } from "./CollectionCard";
import { CollectionStory } from "./CollectionStory";
import theme from "./CollectionTheme.module.css";
import styles from "./HomeCollections.module.css";

/**
 * Vitrin ana sayfasındaki koleksiyon alanları (T-130). Okuma sayfada başlatılır, burada beklenir;
 * ürün listesiyle aynı <Suspense> içinde kaldığı için liste sonradan aşağı kaymaz. `lead` (vitrin
 * karuseli) solda; sağında alanı seçilmiş koleksiyonlar döner (T-137), alan seçilmiş koleksiyon
 * yoksa öne çıkan koleksiyon durur. Biri yoksa diğeri tüm genişliği alır.
 * `children` (ürün rafları) üst satırla koleksiyon rafı arasına girer: önce ürünler gelir. Masaüstünde
 * raflar kaydırdıkça üst üste biner (`.stack`); yığına giren raf `data-shelf` taşır.
 */
export async function HomeCollections({
  data,
  lead,
  children,
}: {
  data: Promise<HomeCollectionsData>;
  lead?: ReactNode;
  children?: ReactNode;
}) {
  const { featured, areas, strip } = await data;
  const side =
    areas.length > 0 ? (
      <AreaCollections collections={areas} />
    ) : featured ? (
      <FeaturedCollection collection={featured} />
    ) : null;
  return (
    <>
      {lead || side ? (
        <div className={styles.top}>
          {lead}
          {side}
        </div>
      ) : null}
      {children || strip.length > 0 ? (
        <div className={styles.stack}>
          {children}
          {strip.length > 0 ? <CollectionStrip collections={strip} /> : null}
        </div>
      ) : null}
    </>
  );
}

/**
 * Öne çıkan koleksiyon (AC-8.2.2-01): vitrin karuselinin sağındaki dikey hikâye kartı. Hiçbir
 * koleksiyona alan seçilmemişse sağ kartta bu durur.
 */
export function FeaturedCollection({ collection }: { collection: FeaturedCollectionData }) {
  return (
    <section
      aria-labelledby="featured-collection-title"
      className={
        collection.color_theme ? `${styles.story} ${theme[collection.color_theme]}` : styles.story
      }
    >
      <CollectionStory
        collection={collection}
        flag="Öne çıkan koleksiyon"
        heading_id="featured-collection-title"
      />
    </section>
  );
}

/**
 * "Koleksiyonlar" rafı (AC-8.2.2-02) ve "Tümünü gör". Fareli geniş ekranda ilk beş afiş yelpaze
 * olarak açılır (T-141), dokunmatikte yatay kayan raftır; düzen yalnız CSS'tedir.
 */
export function CollectionStrip({ collections }: { collections: readonly CountedCollection[] }) {
  return (
    <section aria-labelledby="collections-title" className={styles.shelf} data-shelf>
      <div className={styles.shelf_header}>
        <h2 id="collections-title">
          <Link href={DISCOVERY_PATH} className={styles.shelf_link}>
            Koleksiyonlar
            <ChevronRight size={22} strokeWidth={2.5} aria-hidden />
          </Link>
        </h2>
        <Link
          href={DISCOVERY_PATH}
          className={buttonClass({ variant: "text" })}
          aria-label="Tümünü gör: koleksiyonlar"
        >
          Tümünü gör
        </Link>
      </div>
      <WheelStrip className={styles.strip}>
        {collections.map((collection) => (
          <li key={collection.id}>
            <CollectionCard collection={collection} heading="h3" />
          </li>
        ))}
      </WheelStrip>
    </section>
  );
}
