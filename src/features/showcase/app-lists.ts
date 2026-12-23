/**
 * Listeler sayfasının rafları (DESIGN.md · Listeler), bu sırayla. Ürünler elle seçilir: ürünün sayfa
 * adresi (slug) yazılır. Vitrinden kalkan ürün listede çizilmez.
 */
export const APP_LISTS = [
  {
    slug: "isini-kolaylastiranlar",
    title: "İşini kolaylaştıranlar",
    products: ["atolye-takvimi", "t135-case-cargo-pilot-cargo-pilot-squad", "soruver-asistan"],
  },
  {
    slug: "tek-parmakla-oynananlar",
    title: "Tek parmakla oynananlar",
    products: ["vapur-martisi", "devre-avcisi", "t135-ggj-2026-avci-palyaco-duomask"],
  },
  {
    slug: "sehre-dokunanlar",
    title: "Şehre dokunanlar",
    products: ["mahalle-nobet", "kooperatif-pazar", "kentin-sesleri"],
  },
] as const;
