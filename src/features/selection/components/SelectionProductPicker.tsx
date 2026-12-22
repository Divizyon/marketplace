"use client";

import { useState, type FormEvent } from "react";
import { normalizeText } from "@/shared/text";
import { MATURITY_LABELS } from "@/shared/product-status";
import { Button } from "@/shared/ui/Button";
import { SearchIcon } from "@/shared/ui/icons";
import { Notice } from "@/shared/ui/Notice";
import badge from "@/shared/ui/badge.module.css";
import form from "@/shared/ui/form.module.css";
import {
  CANDIDATE_LIMIT_NOTICE,
  SELECTION_CANDIDATE_LIMIT,
  type SelectionCandidate,
} from "../types";
import { SelectionProductThumb } from "./SelectionProductThumb";
import styles from "./SelectionProductPicker.module.css";

type Props = {
  /** Sunucudan gelen yayındaki ürünler (yalnız Yayında; AC-4.1.2-01). */
  candidates: readonly SelectionCandidate[];
  /** Seçkide zaten olan ürünlerin kimlikleri: "Eklendi" olarak işaretlenir (AC-4.1.2-03). */
  addedIds: ReadonlySet<string>;
  onAdd: (product: SelectionCandidate) => void;
  /**
   * Ad araması sunucuda PostgreSQL ile yapılır (AGENTS.md · Mimari ve güvenlik); Türkçe İ/i, I/ı
   * eşleşmesi veritabanında sağlanır (AC-4.1.2-02). Bileşen metni harf dönüşümü yapmadan, yalnız
   * kırpıp iletir: istemcide küçük harfe çevirmek Türkçe eşleşmeyi bozabilir.
   */
  onSearch: (query: string) => void;
  /** Son aranan metin; arama kutusunun başlangıç değeri. */
  query?: string;
  searching?: boolean;
};

/**
 * Seçkiye ürün ekleme listesi (T-065 · AC-4.1.2-01…03). Sunucu en fazla
 * `SELECTION_CANDIDATE_LIMIT` ürün döndürür; liste o sayıya ulaşınca adıyla arama uyarısı çıkar.
 */
export function SelectionProductPicker({
  candidates,
  addedIds,
  onAdd,
  onSearch,
  query = "",
  searching = false,
}: Props) {
  const [text, setText] = useState(query);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    onSearch(normalizeText(text));
  }

  return (
    <section className={styles.picker} aria-labelledby="selection-picker-title">
      <h2 id="selection-picker-title" className={styles.title}>
        Ürün ekle
      </h2>
      <form role="search" onSubmit={handleSubmit} className={styles.search}>
        <div className={form.field}>
          <label htmlFor="selection-product-search">Ürün adıyla ara</label>
          <input
            id="selection-product-search"
            name="q"
            type="search"
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={searching}>
          <SearchIcon size={16} />
          {searching ? "Aranıyor…" : "Ara"}
        </Button>
      </form>

      {candidates.length === 0 ? (
        <p className={styles.empty}>
          {query ? `“${query}” adında yayındaki ürün yok. Başka bir ad dene.` : "Yayında ürün yok."}
        </p>
      ) : (
        <>
          {candidates.length >= SELECTION_CANDIDATE_LIMIT ? (
            <Notice tone="info" role="status" title={CANDIDATE_LIMIT_NOTICE} />
          ) : null}
          <ul className={styles.list} aria-busy={searching || undefined}>
            {candidates.map((product) => {
              const added = addedIds.has(product.id);
              return (
                <li key={product.id} className={styles.row}>
                  <SelectionProductThumb
                    name={product.name}
                    coverUrl={product.icon_url ?? product.cover_url}
                  />
                  <div className={styles.text}>
                    <span className={styles.name}>{product.name}</span>
                    <span className={styles.team}>{product.team_name ?? "Ekip atanmamış"}</span>
                  </div>
                  {product.maturity ? (
                    <span className={badge.badge}>{MATURITY_LABELS[product.maturity]}</span>
                  ) : null}
                  {added ? (
                    <Button
                      variant="secondary"
                      disabled
                      aria-label={`${product.name} seçkiye eklendi`}
                    >
                      Eklendi
                    </Button>
                  ) : (
                    <Button
                      variant="secondary"
                      aria-label={`${product.name} ürününü seçkiye ekle`}
                      onClick={() => onAdd(product)}
                    >
                      Ekle
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
