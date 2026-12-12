/** Seçki adresleri tek yerde. İstemci bileşenleri de kullanır, sunucuya özel kod içermez. */

/**
 * "Sunumu Bitir" sonrası dönülen seçki detayı.
 * shortcut: seçki detayı Elif'in T-066'sında; o merge olana kadar `/review`'a döner, sonra
 * `/review/selections/${id}` olacak.
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars -- T-066 merge olunca adres id'yi kullanacak
export const SELECTION_DETAIL_PATH = (id: string) => "/review";

/** Sahne ekranı (T-073): seçki detayındaki "Sunumu Başlat" buraya açar. */
export const PRESENT_PATH = (id: string) => `/review/selections/${id}/present`;

/** Sunucu görünümü (T-074): ayrı pencere, review layout'unun Program Ekibi korumasında. */
export const PRESENTER_PATH = (id: string) => `/review/selections/${id}/presenter`;

/** Erişim istatistikleri CSV'si (T-078). */
export const SELECTION_STATS_CSV_PATH = (id: string) => `/review/selections/${id}/stats.csv`;

/** İzleyici sayfası. Seçkide slug yok (#220): adres seçki kimliğidir (uuid). */
export const SELECTION_PAGE_PATH = (id: string) => `/selections/${id}`;

export const SHORT_LINK_PATH = (code: string) => `/s/${code}`;

/** Seçki sayfasındaki "Ürün sayfasına git": seçki sayfası kanalını sayar, vitrine yönlendirir. */
export const SELECTION_GO_PATH = (selection_id: string, product_id: string) =>
  `/selections/${selection_id}/go/${product_id}`;

/** Kapalı ya da vitrinden kalkmış kodun açıldığı ekran (çözümleyici bu kodlarda kimlik döndürmez). */
export const SELECTION_UNAVAILABLE_PATH = "/selections/unavailable";

/** Seçkinin canlı durumu (izleyici yoklaması). */
export const SELECTION_STATE_PATH = (id: string) => `/selections/${id}/state`;

/** Kısa kod biçimi (#220 · selections_short_code_format). */
export const SHORT_CODE_PATTERN = /^[23456789ABCDEFGHJKMNPQRSTUVWXYZ]{8}$/;

/** Adresten gelen seçki kimliği; biçimsiz değer sorguya gitmez. */
export const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
