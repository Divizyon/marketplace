"use client";

import { useState, useTransition } from "react";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import ui from "@/shared/ui/layout.module.css";
import {
  add_collection_product,
  move_collection_product,
  remove_collection_product,
} from "../actions";
import { is_network_error } from "../network";
import { move_item } from "../ordering";
import { save_note } from "../save_note";
import {
  COLLECTION_NETWORK_ERROR,
  COLLECTION_PRODUCT_FAILED,
  type CollectionContents,
  type CollectionProduct,
  type CollectionProductResult,
} from "../types";
import { hidden_products_text } from "../warnings";
import { CollectionProductList } from "./CollectionProductList";
import { CollectionProductPicker } from "./CollectionProductPicker";

/** Sıralama kaydedilince (QA notu, 17 Ara): sıra zaten hemen kaydediliyordu, kullanıcı bilmiyordu. */
export const PRODUCT_ORDER_SAVED = "Sıra kaydedildi.";

type Props = {
  collection_id: string;
  initial_contents: CollectionContents;
  candidates: readonly CollectionProduct[];
};

/**
 * Tema koleksiyonunun ürünleri (AC-8.1.1-02): ekleme, çıkarma ve sıralama hemen kaydedilir. Ekran
 * değişikliği önce kendisi gösterir, sonra sunucudan dönen kayıtlı listeye geçer; hatada önceki ya
 * da sunucunun bildirdiği güncel liste geri gelir.
 */
export function CollectionProductsEditor({ collection_id, initial_contents, candidates }: Props) {
  const [contents, setContents] = useState(initial_contents);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [busy, startChange] = useTransition();
  const { items, hidden_count } = contents;

  function change(
    next: CollectionProduct[],
    call: () => Promise<CollectionProductResult>,
    /** Başarıda gösterilen kısa bildirim. */
    success: string | null = null,
  ) {
    if (busy) return;
    const previous = contents;
    setError(null);
    setSaved(null);
    setContents({ ...contents, items: next });
    startChange(async () => {
      try {
        const result = await call();
        setContents(result.contents ?? previous);
        if (!result.ok) setError(result.error);
        else setSaved(success);
      } catch (failure) {
        setContents(previous);
        setError(is_network_error(failure) ? COLLECTION_NETWORK_ERROR : COLLECTION_PRODUCT_FAILED);
      }
    });
  }

  /** Not kaydı sürerken sıra ve ürün işlemleri beklemez; dönen sonuçtan yalnız notlar alınır. */
  async function handle_save_note(product: CollectionProduct, note: string) {
    const result = await save_note(collection_id, product, note);
    const stored = result.contents?.items.find((item) => item.id === product.id);
    if (stored) {
      setContents((current) => ({
        ...current,
        items: current.items.map((item) =>
          item.id === stored.id ? { ...item, curator_note: stored.curator_note } : item,
        ),
      }));
    } else if (result.contents) {
      setContents(result.contents);
      if (!result.ok) setError(result.error);
    }
    return result.ok ? null : result.error;
  }

  function handle_move(from: number, to: number) {
    const next = move_item(items, from, to);
    const before = next[to + 1]?.id ?? null;
    change(
      next,
      () => move_collection_product(collection_id, items[from].id, before),
      PRODUCT_ORDER_SAVED,
    );
  }

  return (
    <div className={ui.stack_loose}>
      <section className={ui.stack} aria-labelledby="collection-products-title">
        <h2 id="collection-products-title">Ürünler ({items.length})</h2>
        {error ? <ErrorMessage message={error} /> : null}
        {saved ? <Notice tone="success" role="status" title={saved} /> : null}
        {hidden_count > 0 ? (
          <Notice tone="info" role="status" title={hidden_products_text(hidden_count)} />
        ) : null}
        <CollectionProductList
          items={items}
          empty_text="Koleksiyonda henüz ürün yok. Aşağıdaki listeden ürün ekle."
          editing={{
            busy,
            onMove: handle_move,
            onRemove: (product) =>
              change(
                items.filter((item) => item.id !== product.id),
                () => remove_collection_product(collection_id, product.id),
              ),
          }}
          onSaveNote={handle_save_note}
        />
      </section>
      <CollectionProductPicker
        initial_candidates={candidates}
        added_ids={new Set(items.map((item) => item.id))}
        busy={busy}
        onAdd={(product) =>
          change([...items, product], () => add_collection_product(collection_id, product.id))
        }
      />
    </div>
  );
}
