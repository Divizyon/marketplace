/**
 * Üst menüdeki arama kutusu (`SiteSearch`) ile vitrin filtre formu (`ShowcaseFilters`) arasındaki
 * köprü. Arama kutusu kök layout'ta, filtre formu vitrin sayfasında durur; aynı React ağacında
 * değiller. Arama metni ve gezinme mantığı filtre formunda kalır (AC-3.4.2-01, -03): kutu yazılanı
 * olayla bildirir, form adresteki `q` değişince kutuyu olayla günceller.
 */

/** Kutudan forma: kullanıcı yazdı (`submit: false`) ya da Enter'a bastı (`submit: true`). */
export const SEARCH_INPUT_EVENT = "showcase:search-input";

/** Formdan kutuya: adresteki arama metni başka yoldan değişti (geri tuşu, etiket kaldırma). */
export const SEARCH_SYNC_EVENT = "showcase:search-sync";

export type SearchInputDetail = { q: string; submit: boolean };
export type SearchSyncDetail = { q: string };

/**
 * Yazılanı vitrin formuna iletir. Form dinliyorsa olayı `preventDefault` ile üstlenir ve `true`
 * döner; vitrin sayfasında değilsek ya da form yoksa `false` döner, kutu kendi başına gönderir.
 */
export function sendSearchInput(detail: SearchInputDetail): boolean {
  const event = new CustomEvent<SearchInputDetail>(SEARCH_INPUT_EVENT, {
    detail,
    cancelable: true,
  });
  return !window.dispatchEvent(event);
}

export function sendSearchSync(detail: SearchSyncDetail) {
  window.dispatchEvent(new CustomEvent<SearchSyncDetail>(SEARCH_SYNC_EVENT, { detail }));
}
