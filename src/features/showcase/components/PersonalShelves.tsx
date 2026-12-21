"use client";

import Link from "next/link";
import { useSyncExternalStore, type CSSProperties } from "react";
import { AppIcon } from "@/shared/product-card/AppIcon";
import { WheelStrip } from "@/shared/ui/WheelStrip";
import { usePersonalList, type PersonalList, type PersonalProduct } from "../personal-store";
import styles from "./PersonalShelves.module.css";

const TITLES: Record<PersonalList, string> = {
  saved: "Kaydettiklerin",
  recent: "Son baktıkların",
};

function Item({ product }: { product: PersonalProduct }) {
  return (
    <Link href={`/showcase/${product.slug}`} prefetch={false} className={styles.item}>
      <AppIcon name={product.name} coverUrl={null} size="md" />
      <span className={styles.text}>
        <span className={styles.name}>{product.name}</span>
        <span className={styles.meta}>{product.category || product.summary}</span>
      </span>
    </Link>
  );
}

function Shelf({ list, items }: { list: PersonalList; items: readonly PersonalProduct[] }) {
  const id = `personal-${list}`;
  return (
    <section aria-labelledby={id} className={styles.shelf}>
      <h2 id={id} className={styles.title}>
        {TITLES[list]}
      </h2>
      <WheelStrip className={styles.strip}>
        {items.map((product, index) => (
          <li key={product.slug} style={{ "--i": Math.min(index, 6) } as CSSProperties}>
            <Item product={product} />
          </li>
        ))}
      </WheelStrip>
    </section>
  );
}

/**
 * Vitrinde ziyaretçiye özel iki raf: kaydettiği ve son baktığı ürünler. Liste boşsa raf çizilmez;
 * sunucuda ve ilk boyamada boş olduğu için yalnız tarayıcıda görünür. Masaüstünde gizlidir: aynı
 * listeler kenar çubuğundan açılır.
 */
export function PersonalShelves() {
  const saved = usePersonalList("saved");
  const recent = usePersonalList("recent");
  if (saved.length === 0 && recent.length === 0) return null;
  return (
    <div className={`${styles.shelves} ${styles.personal}`}>
      {saved.length > 0 ? <Shelf list="saved" items={saved} /> : null}
      {recent.length > 0 ? <Shelf list="recent" items={recent} /> : null}
    </div>
  );
}

const noop = () => () => {};

/**
 * Kaydettiklerin / Son baktıkların sayfasının listesi. Liste tarayıcıda durduğu için sunucuda ve
 * ilk boyamada hiçbir şey çizilmez; boş liste mesajı yalnız tarayıcı okuduktan sonra görünür.
 */
export function PersonalListView({ list }: { list: PersonalList }) {
  const items = usePersonalList(list);
  const ready = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  if (!ready) return null;
  if (items.length === 0) {
    return (
      <p className={styles.empty}>
        {list === "saved"
          ? "Henüz ürün kaydetmedin. Ürün sayfasındaki kalple buraya eklersin."
          : "Henüz bir ürüne bakmadın. Açtığın ürünler burada görünür."}
      </p>
    );
  }
  return (
    <ul className={styles.grid}>
      {items.map((product, index) => (
        <li key={product.slug} style={{ "--i": Math.min(index, 10) } as CSSProperties}>
          <Item product={product} />
        </li>
      ))}
    </ul>
  );
}
