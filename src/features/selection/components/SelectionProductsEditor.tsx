"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import form from "@/shared/ui/form.module.css";
import {
  addSelectionProduct,
  removeSelectionProduct,
  reorderSelectionProducts,
  setSelectionProductNote,
} from "../actions";
import {
  addProduct,
  moveProduct,
  removeProduct,
  setProductNote,
  toOrderedProductIds,
} from "../ordering";
import {
  SELECTION_STALE_HELP,
  type SelectionCandidate,
  type SelectionProductActionResult,
  type SelectionProductItem,
} from "../types";
import { unpublishedProductsText } from "../warnings";
import { SelectionProductList } from "./SelectionProductList";
import { SelectionProductPicker } from "./SelectionProductPicker";
import styles from "./SelectionProductsEditor.module.css";

type Props = {
  selectionId: string;
  /** Seçkinin bilinen son sürümü (`updated_at`); SelectionDetail tutar. */
  version: string;
  /** Başarılı her işlemden dönen yeni sürüm SelectionDetail'e yazılır. */
  onVersionChange: (updatedAt: string) => void;
  /** Seçkideki ürünler, `position` sırasıyla. */
  initialItems: readonly SelectionProductItem[];
  /** Sunucudaki PostgreSQL aramasının sonucu: yalnız Yayında ürünler (AC-4.1.2-01, -02). */
  candidates: readonly SelectionCandidate[];
  onSearch: (query: string) => void;
  query?: string;
  searching?: boolean;
  /** Arşivdeki seçki (T-066 · AC-4.1.3-03): ürün ekleme, sıralama, not ve çıkarma kapalı. */
  readOnly?: boolean;
  /** Ürün çıkarmadan önce onay istenir (T-066 · AC-4.1.3-02). */
  confirmRemove?: boolean;
};

type Failure = Extract<SelectionProductActionResult, { ok: false }>;

/**
 * Seçkiye ürün ekleme, sıralama ve not (T-065 · AC-4.1.2-01…05). Ekran durumu ordering.ts
 * fonksiyonlarıyla hemen değişir; aynı değişiklik `add_selection_product`, `remove_selection_product`,
 * `reorder_selection_products` ya da `set_selection_product_note` server action'ıyla kaydedilir.
 *
 * Kayıtlar sırayla gider: her biri bir öncekinin döndürdüğü sürümle çağrılır (hızlı ardışık
 * tıklamalar birbirini "eski sürüm" saymaz). Bir kayıt başarısız olursa liste son kaydedilen hâline
 * döner, sıradaki kayıtlar gönderilmez ve hata gösterilir. Başka biri seçkiyi değiştirdiyse
 * (`null` dönüş) güncel hali yükleme düğmesi çıkar (AC-4.1.3-05).
 */
export function SelectionProductsEditor({
  selectionId,
  version,
  onVersionChange,
  initialItems,
  candidates,
  onSearch,
  query,
  searching,
  readOnly = false,
  confirmRemove = false,
}: Props) {
  const [items, setItems] = useState<SelectionProductItem[]>(() => [...initialItems]);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [saving, setSaving] = useState(false);
  const itemsRef = useRef<SelectionProductItem[]>(items);
  const savedRef = useRef<SelectionProductItem[]>(items);
  const versionRef = useRef(version);
  const queueRef = useRef<Promise<void>>(Promise.resolve());
  const pendingRef = useRef(0);
  const generationRef = useRef(0);

  // Bilgi formu kaydedince sürüm üstten değişir; sıradaki ürün işlemi onu kullanır.
  useEffect(() => {
    versionRef.current = version;
  }, [version]);

  const addedIds = new Set(items.map((item) => item.product.id));
  const unpublishedCount = items.filter((item) => item.unpublished).length;

  function apply(
    change: (current: SelectionProductItem[]) => SelectionProductItem[],
    save: (version: string, next: SelectionProductItem[]) => Promise<SelectionProductActionResult>,
  ) {
    const next = change(itemsRef.current);
    if (next === itemsRef.current) return;
    itemsRef.current = next;
    setItems(next);
    setFailure(null);

    const generation = generationRef.current;
    pendingRef.current += 1;
    setSaving(true);
    queueRef.current = queueRef.current.then(async () => {
      try {
        if (generation !== generationRef.current) return;
        let result: SelectionProductActionResult;
        try {
          result = await save(versionRef.current, next);
        } catch {
          result = { ok: false, error: "Bağlantı kurulamadı. Değişiklik kaydedilmedi." };
        }
        if (generation !== generationRef.current) return;
        if (result.ok) {
          versionRef.current = result.updated_at;
          savedRef.current = next;
          onVersionChange(result.updated_at);
          return;
        }
        // Başarısız: liste son kaydedilen hâline döner, sıradaki kayıtlar gönderilmez.
        generationRef.current += 1;
        itemsRef.current = savedRef.current;
        setItems(savedRef.current);
        setFailure(result);
      } finally {
        pendingRef.current -= 1;
        if (pendingRef.current === 0) setSaving(false);
      }
    });
  }

  function handleAdd(product: SelectionCandidate) {
    apply(
      (current) =>
        current.some((item) => item.product.id === product.id)
          ? current
          : addProduct(current, product),
      (v) => addSelectionProduct(selectionId, v, product.id),
    );
  }

  function handleRemove(productId: string) {
    apply(
      (current) => removeProduct(current, productId),
      (v) => removeSelectionProduct(selectionId, v, productId),
    );
  }

  function handleMove(from: number, to: number) {
    apply(
      (current) => {
        const next = moveProduct(current, from, to);
        return next.every((item, i) => item === current[i]) ? current : next;
      },
      (v, next) => reorderSelectionProducts(selectionId, v, toOrderedProductIds(next)),
    );
  }

  function handleNote(productId: string, note: string | null) {
    apply(
      (current) => setProductNote(current, productId, note),
      (v) => setSelectionProductNote(selectionId, v, productId, note ?? ""),
    );
  }

  return (
    <div className={styles.editor}>
      <section
        className={styles.selected}
        aria-labelledby="selection-products-title"
        aria-busy={saving}
      >
        <h2 id="selection-products-title" className={styles.title}>
          Seçkideki ürünler ({items.length})
        </h2>
        {failure?.stale ? (
          <Notice tone="error" title={failure.error}>
            <p>{SELECTION_STALE_HELP}</p>
            <Button variant="secondary" onClick={() => window.location.reload()}>
              Güncel hali yükle
            </Button>
          </Notice>
        ) : failure ? (
          <Notice tone="error" title={failure.error} />
        ) : null}
        {saving ? <p className={form.help}>Kaydediliyor…</p> : null}
        {unpublishedCount > 0 ? (
          <Notice tone="error" role="status" title={unpublishedProductsText(unpublishedCount)}>
            {readOnly
              ? "Ziyaretçiler bu ürünleri seçkide görmez."
              : "Ziyaretçiler bu ürünleri seçkide görmez. İstersen seçkiden çıkarabilirsin."}
          </Notice>
        ) : null}
        <SelectionProductList
          items={items}
          onMove={handleMove}
          onRemove={handleRemove}
          onNoteChange={handleNote}
          readOnly={readOnly}
          confirmRemove={confirmRemove}
        />
      </section>
      {readOnly ? null : (
        <SelectionProductPicker
          candidates={candidates}
          addedIds={addedIds}
          onAdd={handleAdd}
          onSearch={onSearch}
          query={query}
          searching={searching}
        />
      )}
    </div>
  );
}
