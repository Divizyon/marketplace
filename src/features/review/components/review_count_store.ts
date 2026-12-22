import type { ReviewCountKey } from "./review_links";

type Values = Partial<Record<ReviewCountKey, number | null>>;

/*
 * Sayıları inceleme layout'u okur, kenar çubuğu ise kök layout'tadır. Sorgular vitrin sayfalarında
 * çalışmasın diye sayılar kök layout'ta okunmaz; `ReviewNav` çözülen değerleri buraya yazar.
 */
let values: Values = {};
const EMPTY: Values = {};
const listeners = new Set<() => void>();

export function set_review_count(key: ReviewCountKey, value: number | null) {
  if (values[key] === value) return;
  values = { ...values, [key]: value };
  listeners.forEach((listener) => listener());
}

/** Panelden çıkınca boşalır; dönüşte eski sayı görünmez. */
export function clear_review_counts() {
  values = EMPTY;
  listeners.forEach((listener) => listener());
}

export function subscribe_review_counts(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export const read_review_counts = () => values;
export const read_server_review_counts = () => EMPTY;
