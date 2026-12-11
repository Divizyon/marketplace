"use client";

import { useState } from "react";
import { addProduct, moveProduct, removeProduct, setProductNote } from "../ordering";
import type { SelectionCandidate, SelectionProductItem } from "../types";
import { SelectionProductList } from "./SelectionProductList";
import { SelectionProductPicker } from "./SelectionProductPicker";
import styles from "./SelectionProductsEditor.module.css";

type Props = {
  /** Seçkideki ürünler, `position` sırasıyla. */
  initialItems: readonly SelectionProductItem[];
  /** Sunucudaki PostgreSQL aramasının sonucu: yalnız Yayında ürünler (AC-4.1.2-01, -02). */
  candidates: readonly SelectionCandidate[];
  onSearch: (query: string) => void;
  query?: string;
  searching?: boolean;
};

/**
 * Seçkiye ürün ekleme, sıralama ve not (T-065 · AC-4.1.2-01…05). Ekran durumu ordering.ts
 * fonksiyonlarıyla değişir.
 *
 * Veri bağlantısı yok: `selection_products` ve ilgili RPC'ler (divizyon-veri #220) dev'e uygulanıp
 * tipler üretilince her değişiklik `add_selection_product`, `remove_selection_product`,
 * `reorder_selection_products` ve `set_selection_product_note` server action'larına bağlanacak.
 */
export function SelectionProductsEditor({
  initialItems,
  candidates,
  onSearch,
  query,
  searching,
}: Props) {
  const [items, setItems] = useState<SelectionProductItem[]>(() => [...initialItems]);
  const addedIds = new Set(items.map((item) => item.product.id));

  return (
    <div className={styles.editor}>
      <section className={styles.selected} aria-labelledby="selection-products-title">
        <h2 id="selection-products-title" className={styles.title}>
          Seçkideki ürünler ({items.length})
        </h2>
        <SelectionProductList
          items={items}
          onMove={(from, to) => setItems((current) => moveProduct(current, from, to))}
          onRemove={(id) => setItems((current) => removeProduct(current, id))}
          onNoteChange={(id, note) => setItems((current) => setProductNote(current, id, note))}
        />
      </section>
      <SelectionProductPicker
        candidates={candidates}
        addedIds={addedIds}
        onAdd={(product) => setItems((current) => addProduct(current, product))}
        onSearch={onSearch}
        query={query}
        searching={searching}
      />
    </div>
  );
}
