"use client";

import { useState, useTransition, type FormEvent } from "react";
import { MATURITY_LABELS } from "@/shared/product-status";
import { normalizeText } from "@/shared/text";
import { Button } from "@/shared/ui/Button";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";
import { SearchIcon } from "@/shared/ui/icons";
import { Notice } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import form from "@/shared/ui/form.module.css";
import { search_candidates } from "../actions";
import {
  COLLECTION_CANDIDATE_LIMIT,
  COLLECTION_LOAD_FAILED,
  COLLECTION_SEARCH_MAX,
  type CollectionProduct,
} from "../types";
import { CollectionProductThumb } from "./CollectionProductThumb";
import styles from "./CollectionProductPicker.module.css";

type Props = {
  /** Sayfayla gelen ilk liste: yayındaki ürünler, A–Z. */
  initial_candidates: readonly CollectionProduct[];
  added_ids: ReadonlySet<string>;
  busy: boolean;
  onAdd: (product: CollectionProduct) => void;
};

/**
 * Tema koleksiyonuna ürün ekleme listesi (AC-8.1.1-02): yalnız yayındaki ürünler, arama sunucuda.
 * Arama adrese yazılmaz: aynı sayfadaki formda kaydedilmemiş değişiklik olabilir ve adres değişimi
 * çıkış uyarısının geçmiş girdisini bozar.
 */
export function CollectionProductPicker({ initial_candidates, added_ids, busy, onAdd }: Props) {
  const [text, setText] = useState("");
  const [result, setResult] = useState({ query: "", candidates: initial_candidates });
  const [error, setError] = useState<string | null>(null);
  const [searching, startSearch] = useTransition();

  function handle_submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (searching) return;
    const query = normalizeText(text);
    startSearch(async () => {
      try {
        const found = await search_candidates(query);
        setError(found.ok ? null : found.error);
        if (found.ok) setResult({ query, candidates: found.data });
      } catch {
        setError(COLLECTION_LOAD_FAILED);
      }
    });
  }

  const { query, candidates } = result;
  return (
    <section className={styles.picker} aria-labelledby="collection-picker-title">
      <h3 id="collection-picker-title" className={styles.title}>
        Ürün ekle
      </h3>
      <form role="search" onSubmit={handle_submit} className={styles.search}>
        <div className={form.field}>
          <label htmlFor="collection-product-search">Ürün ara</label>
          <input
            id="collection-product-search"
            type="search"
            maxLength={COLLECTION_SEARCH_MAX}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={searching}>
          <SearchIcon size={16} />
          {searching ? "Aranıyor…" : "Ara"}
        </Button>
      </form>
      {error ? <ErrorMessage message={error} /> : null}
      {candidates.length === 0 ? (
        <p role="status" className={styles.empty}>
          {query
            ? `“${query}” aramasına uyan yayında ürün yok. Başka bir sözcük dene.`
            : "Yayında ürün yok."}
        </p>
      ) : (
        <>
          {candidates.length >= COLLECTION_CANDIDATE_LIMIT ? (
            <Notice
              tone="info"
              role="status"
              title={`İlk ${COLLECTION_CANDIDATE_LIMIT} ürün gösteriliyor. Aradığını bulamadıysan adıyla ara.`}
            />
          ) : null}
          <ul
            className={styles.list}
            aria-label="Eklenebilir ürünler"
            aria-busy={searching || undefined}
          >
            {candidates.map((product) => {
              const added = added_ids.has(product.id);
              return (
                <li key={product.id} className={styles.row}>
                  <CollectionProductThumb name={product.name} coverUrl={product.cover_url} />
                  <div className={styles.text}>
                    <span className={styles.name}>{product.name}</span>
                    <span className={styles.team}>{product.team_name ?? "Ekip atanmamış"}</span>
                  </div>
                  {product.maturity ? (
                    <span className={badge.badge}>{MATURITY_LABELS[product.maturity]}</span>
                  ) : null}
                  <Button
                    variant="secondary"
                    disabled={added || busy}
                    aria-label={
                      added
                        ? `${product.name} koleksiyona eklendi`
                        : `${product.name} ürününü koleksiyona ekle`
                    }
                    onClick={() => onAdd(product)}
                  >
                    {added ? "Eklendi" : "Ekle"}
                  </Button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
