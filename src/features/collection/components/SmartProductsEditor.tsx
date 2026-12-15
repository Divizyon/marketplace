"use client";

import { useState, useTransition, type ReactNode } from "react";
import { MATURITY_LABELS } from "@/shared/product-status";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { Notice } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import ui from "@/shared/ui/layout.module.css";
import { is_network_error } from "../network";
import { save_note } from "../save_note";
import { exclude_product, include_product, pin_product, unpin_product } from "../smart-actions";
import {
  MAX_PINS,
  type RuleOptions,
  type RuleValues,
  type SmartContents,
  type SmartResult,
} from "../smart-rules";
import {
  COLLECTION_NETWORK_ERROR,
  COLLECTION_PRODUCT_FAILED,
  type CollectionProduct,
} from "../types";
import { CollectionNoteEditor } from "./CollectionNoteEditor";
import styles from "./CollectionProductList.module.css";
import { CollectionProductPicker } from "./CollectionProductPicker";
import { CollectionProductThumb } from "./CollectionProductThumb";
import { SmartRuleForm } from "./SmartRuleForm";

type Props = {
  collection_id: string;
  initial_rule: RuleValues | null;
  options: RuleOptions;
  initial_contents: SmartContents;
  /** Sabitlenebilecek yayındaki ürünlerin ilk listesi. */
  candidates: readonly CollectionProduct[];
};

/**
 * Akıllı koleksiyonun kuralı ve ürünleri (T-126 · US-8.1.2). Sabitleme ve hariç tutma hemen
 * kaydedilir; liste her işlemden sonra sunucudan dönen hâline geçer.
 */
export function SmartProductsEditor({
  collection_id,
  initial_rule,
  options,
  initial_contents,
  candidates,
}: Props) {
  const [contents, setContents] = useState(initial_contents);
  const [error, setError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [busy, startChange] = useTransition();
  const { items, pinned_ids, hidden_pin_ids, excluded } = contents;
  const pins_full = pinned_ids.length + hidden_pin_ids.length >= MAX_PINS;

  function change(
    action: (collection_id: string, product_id: string) => Promise<SmartResult>,
    product_id: string,
    done: string,
  ) {
    if (busy) return;
    setError(null);
    setAnnouncement("");
    startChange(async () => {
      try {
        const result = await action(collection_id, product_id);
        if (result.contents) setContents(result.contents);
        if (result.ok) setAnnouncement(done);
        else setError(result.error);
      } catch (failure) {
        setError(is_network_error(failure) ? COLLECTION_NETWORK_ERROR : COLLECTION_PRODUCT_FAILED);
      }
    });
  }
  const pin = (product: CollectionProduct) =>
    change(pin_product, product.id, `${product.name} sabitlendi.`);

  /** Küratör notu (T-127). Dönen sonuçtan yalnız bu ürünün notu alınır; ürün düştüyse satırı kalkar. */
  async function handle_save_note(product: CollectionProduct, note: string) {
    setError(null);
    const result = await save_note(collection_id, product, note);
    if (result.contents) {
      const stored = result.contents.items.find((item) => item.id === product.id);
      setContents((current) => ({
        ...current,
        items: current.items.flatMap((item) => {
          if (item.id !== product.id) return [item];
          return stored ? [{ ...item, curator_note: stored.curator_note }] : [];
        }),
      }));
      // Satırla birlikte hatası da kaybolur; liste üstünde gösterilir.
      if (!stored && !result.ok) setError(result.error);
    }
    return result.ok ? null : result.error;
  }

  return (
    <div className={ui.stack_loose}>
      <SmartRuleForm
        collection_id={collection_id}
        initial_rule={initial_rule}
        options={options}
        onSaved={setContents}
      />

      <section className={ui.stack} aria-labelledby="collection-products-title">
        <h2 id="collection-products-title">Ürünler ({items.length})</h2>
        <p className={ui.muted}>
          En fazla {MAX_PINS} ürünü başa sabitleyebilir, kurala uyan bir ürünü hariç tutabilirsin.
        </p>
        {error ? <ErrorMessage message={error} /> : null}
        {hidden_pin_ids.map((id) => (
          <Notice
            key={id}
            tone="info"
            title="Sabitlediğin bir ürün yayında olmadığı için görünmüyor ama yer tutuyor."
          >
            <Button
              variant="text"
              disabled={busy}
              onClick={() => change(unpin_product, id, "Sabit kaldırıldı.")}
            >
              Sabiti kaldır
            </Button>
          </Notice>
        ))}
        {items.length === 0 ? (
          <p className={styles.empty}>
            Koleksiyonda henüz ürün yok. Kuralı kaydet ya da aşağıdan bir ürün sabitle.
          </p>
        ) : (
          <ol
            className={styles.list}
            aria-label="Koleksiyondaki ürünler"
            aria-busy={busy || undefined}
          >
            {items.map((product, index) => {
              const pinned = pinned_ids.includes(product.id);
              return (
                <ProductRow
                  key={product.id}
                  product={product}
                  position={index + 1}
                  pinned={pinned}
                  note={
                    <CollectionNoteEditor product={product} busy={busy} onSave={handle_save_note} />
                  }
                >
                  {pinned ? (
                    <Button
                      variant="text"
                      aria-label={`${product.name} ürününün sabitini kaldır`}
                      disabled={busy}
                      onClick={() =>
                        change(unpin_product, product.id, `${product.name} artık sabit değil.`)
                      }
                    >
                      Sabiti kaldır
                    </Button>
                  ) : (
                    <Button
                      variant="text"
                      aria-label={`${product.name} ürününü sabitle`}
                      disabled={busy || pins_full}
                      onClick={() => pin(product)}
                    >
                      Sabitle
                    </Button>
                  )}
                  <Button
                    variant="text"
                    aria-label={`${product.name} ürününü hariç tut`}
                    disabled={busy}
                    onClick={() =>
                      change(exclude_product, product.id, `${product.name} hariç tutuldu.`)
                    }
                  >
                    Hariç tut
                  </Button>
                </ProductRow>
              );
            })}
          </ol>
        )}
        <p role="status" className="visually_hidden">
          {announcement}
        </p>
      </section>

      {excluded.length > 0 ? (
        <section className={ui.stack} aria-labelledby="excluded-products-title">
          <h3 id="excluded-products-title">Hariç tutulanlar ({excluded.length})</h3>
          <ul className={styles.list} aria-label="Hariç tutulan ürünler">
            {excluded.map((product) => (
              <ProductRow key={product.id} product={product}>
                <Button
                  variant="text"
                  aria-label={`${product.name} ürününü geri al`}
                  disabled={busy}
                  onClick={() =>
                    change(include_product, product.id, `${product.name} artık hariç tutulmuyor.`)
                  }
                >
                  Geri al
                </Button>
              </ProductRow>
            ))}
          </ul>
        </section>
      ) : null}

      <div className={ui.stack}>
        <p className={ui.muted}>
          {pins_full
            ? `${MAX_PINS} sabit yerin hepsi dolu. Yeni ürün eklemek için birinin sabitini kaldır.`
            : "Buradan eklediğin ürün, kurala uymasa da koleksiyonun başına sabitlenir."}
        </p>
        <CollectionProductPicker
          initial_candidates={candidates}
          added_ids={new Set(items.map((item) => item.id))}
          busy={busy || pins_full}
          onAdd={pin}
        />
      </div>
    </div>
  );
}

function ProductRow({
  product,
  position,
  pinned = false,
  note,
  children,
}: {
  product: CollectionProduct;
  position?: number;
  pinned?: boolean;
  note?: ReactNode;
  children: ReactNode;
}) {
  return (
    <li className={styles.row}>
      <div className={styles.main}>
        {position ? (
          <span className={styles.position} aria-hidden="true">
            {position}
          </span>
        ) : null}
        <CollectionProductThumb name={product.name} coverUrl={product.cover_url} />
        <div className={styles.text}>
          <span className={styles.name}>{product.name}</span>
          <span className={styles.team}>{product.team_name ?? "Ekip atanmamış"}</span>
        </div>
        <ul className={badge.badges}>
          {pinned ? <li className={`${badge.badge} ${badge.accent}`}>Sabit</li> : null}
          {product.maturity ? (
            <li className={badge.badge}>{MATURITY_LABELS[product.maturity]}</li>
          ) : null}
          {product.archived ? <li className={badge.badge}>Arşiv</li> : null}
        </ul>
        <div className={styles.actions}>{children}</div>
      </div>
      {note}
    </li>
  );
}
