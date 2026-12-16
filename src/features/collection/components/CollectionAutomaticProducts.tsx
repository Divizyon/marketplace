"use client";

import { useState } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { save_note } from "../save_note";
import type { CollectionProduct } from "../types";
import { CollectionProductList } from "./CollectionProductList";

type Props = {
  collection_id: string;
  items: readonly CollectionProduct[];
  empty_text: string;
};

/**
 * Ürünleri kendiliğinden belirlenen koleksiyonun listesi: sıra ve üyelik salt okunur, küratör notu
 * yazılabilir (AC-8.1.3-02). Action sayfayı tazelediği için güncel liste `items` ile gelir.
 */
export function CollectionAutomaticProducts({ collection_id, items, empty_text }: Props) {
  const [error, setError] = useState<string | null>(null);

  async function handle_save(product: CollectionProduct, note: string) {
    setError(null);
    const result = await save_note(collection_id, product, note);
    if (result.ok) return null;
    // Ürün listeden düştüyse satırıyla birlikte hatası da kaybolur; liste üstünde gösterilir.
    if (result.contents && !result.contents.items.some((item) => item.id === product.id)) {
      setError(result.error);
    }
    return result.error;
  }

  return (
    <>
      {error ? <ErrorMessage message={error} /> : null}
      <CollectionProductList items={items} empty_text={empty_text} onSaveNote={handle_save} />
    </>
  );
}
