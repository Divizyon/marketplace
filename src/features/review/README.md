# review

**Epic 2 · İnceleme ve yayın** — US-2.1.1 … US-2.5.3 (ADR v8 §1, §4.4, §4.8)

İnceleme kuyruğu, önizleme (`@/shared/product-detail`), yayımlama, geri çevirme, yayından kaldırma, arşiv.

Klasör `showcase` ile aynı düzende doldurulur:

```
components/   actions.ts   queries.ts   schemas.ts   types.ts
```

Başlamadan önce gerekenler:

- `marketplace` şeması (Tech Lead · 2 Ara hedefi kaçtı, yeni tarih belirlenecek) ve `npm run db:types`
- `requireProgramTeam()` (lib/auth · Tech Lead)
- Durum geçişleri koşullu güncellemeyle yapılır (`updated_at`) — ADR v8 §4.4

## İnceleme önizlemesi (T-019 · US-2.2.1)

Route: `/review/[id]` (`id` = `products.id`), kod `preview/` alt klasöründe. Taslak PR: bu dalda
yalnızca önizlemeye özel parçalar var (Tech Lead kararı, 7 Ara). Feature'lar arası import yok;
`shared/`'a ve diğer feature'lara dokunulmadı.

- **Yetki:** `getReviewPreview` her okumadan önce `requireProgramTeam()`'i çağırır (AC-2.2.1-02;
  gövdesi #57'de, testte taklit edilir). Önizleme hiçbir şey yazmaz, sayfa indekslenmez.
- **Okuma:** vitrin görünümleri değil, ana tablolar okunur (görünümler yalnızca yayındaki ürünleri
  içerir): `products` (`id, slug, name, status, maturity, updated_at, video_url`), gömülü
  `product_links`, `product_images`, `product_members`; yayındaki üründe en son `product_revisions`
  (`id, status, submitted_at`); etiketler için `link_types`, `project_roles`; ekip adları için
  `ortak.users` (`id, name, surname`). Hedef tasarımdaki `get_review_item` RPC'si dev'de yok
  (envanter v2.1); gelince okumalar onunla değiştirilir.
- **dev'de RLS teyidi bekliyor:** Program Ekibi'nin `pending_review` ürünü ve `pending` revizyonu
  okuyabildiği teyitli. `product_images`, `product_links`, `product_members` ve `ortak.users` için
  Program Ekibi okuması teyitli değil; izin yoksa RLS satırları süzer ve liste boş döner, hata vermez.
- **Geri çekilme (AC-2.2.1-04):** `review-state.ts`. Ürün `pending_review` değilse ya da son revizyon
  `pending` değilse onay/ret butonları pasif ve bilgilendirme gösterilir. Kontrol yalnızca sayfa
  açılışında; canlı izleme yok (öneri: gerekirse T-020/T-021'de karar anında koşullu güncelleme
  zaten çakışmayı yakalar, ek olarak sayfa odaklanınca yenileme düşünülebilir).
- **Onay/ret butonları:** yalnızca yerleşim; işlev T-020 (onay) ve T-021 (geri çevirme) ile gelir.
- **Bağlantı kontrolü:** kayıtlı `check_status` / `checked_at` gösterilir; önizleme kontrolü
  yeniden çalıştırmaz (B-15).
- **VARSAYIM:** ekip adları `ortak.users`'tan; ziyaretçiye görünürlük kararı açık (Profil görünürlük
  izni). Sprint gösterilmez: `products.sprint_id` yok (T-018'deki gibi).

### Bekleyen önkoşul

Aşağıdakiler ayrı bir önkoşul task'ında (`shared/`) yapılacak; o zamana kadar ekranda yer tutucu
var (`TODO: önkoşul task — shared`). Veri `getReviewPreview`'dan tipli olarak (`ReviewPreviewData`)
hazır döner; ortak bileşenler gelince prop olarak verilir.

| Önizleme parçası             | Beklediği ortak bileşen / mantık                                                           | Hazır veri                        |
| ---------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------- |
| Vitrin kartı                 | `ProductCard`'ın ortak görünümü (şu an `showcase` içinde, `/showcase` linkli)              | `product`                         |
| Ürün sayfası (detay)         | `shared/product-detail/ProductDetail`                                                      | ürün alanları önkoşulla eklenecek |
| Galeri (görseller)           | `ProductDetail` galeri prop'u + imzalı URL üretimi (repoda yok; bucket adı tahmin edilmez) | `images` (`url: null`)            |
| Bağlantılar (yeni sekmede)   | `ProductDetail` bağlantı prop'u                                                            | `links`                           |
| Ekip                         | `ProductDetail` ekip prop'u                                                                | `members` (adlar VARSAYIM)        |
| Video (sayfa içinde oynar)   | `ProductDetail` video prop'u + YouTube/Loom embed dönüşümü                                 | `product.video_url`               |
| Destek e-postası             | `ProductDetail` destek e-postası prop'u                                                    | önkoşulla eklenecek               |
| Değişen alan vurgusu/listesi | Ortak `revision-diff` karşılaştırma mantığı (şu an `product-submission`)                   | `revision`                        |
| Zorunlu alan listesi         | Ortak gönderim doğrulaması (`checkProductSubmission`); T-013 ile birleşecek                | —                                 |
