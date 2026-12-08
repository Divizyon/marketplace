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

Route: `/review/[id]` (`id` = `products.id`), kod `preview/` alt klasöründe. Kart ve ürün sayfası
vitrinle aynı ortak bileşenlerdir (T-058 PR1, #71): `shared/product-card/ProductCard` ve
`shared/product-detail/ProductDetail`. Feature'lar arası import yok; `shared/`'a dokunulmadı.

- **Yetki:** `getReviewPreview` her okumadan önce `requireProgramTeam()`'i çağırır (AC-2.2.1-02;
  gövdesi #57'de, testte taklit edilir). Önizleme hiçbir şey yazmaz, sayfa indekslenmez.
- **Okuma:** vitrin görünümleri değil, ana tablolar okunur (görünümler yalnızca yayındaki ürünleri
  içerir): `products` (`id, slug, name, summary, description, category, platform, source,
partner_id, support_email, status, maturity, updated_at, video_url`), gömülü `product_links`,
  `product_images`, `product_technologies`; yayındaki üründe en son `product_revisions`
  (`id, status, submitted_at, changes`); bağlantı etiketleri için `link_types`. `platform`, `source`,
  `partner_id` ve teknolojiler ekranda gösterilmez, yalnızca revizyon karşılaştırması için okunur.
  Hedef tasarımdaki `get_review_item` RPC'si dev'de yok (envanter v2.1); gelince okumalar onunla
  değiştirilir.
- **dev'de RLS teyidi bekliyor:** Program Ekibi'nin `pending_review` ürünü ve `pending` revizyonu
  okuyabildiği teyitli. `product_images`, `product_links` ve `product_technologies` için Program
  Ekibi okuması teyitli değil; izin yoksa RLS satırları süzer ve liste boş döner, hata vermez.
- **Kart:** `ProductCard` önizlemede bağlantısız `<div className="card">` içinde çizilir.
- **Ürün sayfası:** `ProductDetail`'e `images`, `links`, `video_url` ve `support_email` verilir.
- **Galeri:** `requireProgramTeam()` sonrası `storage_key`'ler `shared/product-images`
  `signStorageKeys(supabase, keys)` ile kullanıcının oturumuyla imzalanır (#75). Kapak ve galeri tek
  listede, ürün düzenleme sayfasıyla aynı sırada: kapak önce, galeri `position` sırasıyla. İmza
  üretilemeyen görsel `url: null` kalır ve çizilmez. Revizyon görsellere girmez; her zaman yayındaki
  görseller gösterilir.
- **Zorunlu alanlar:** `shared/product-rules` `checkProductSubmission` (#74), ürün ekibinin gönderim
  kuralıyla aynı. İlk başvuruda kayıttaki, bekleyen revizyonda düzenlenmiş (yayına çıkacak) değerler
  denetlenir; `slug` ve `maturity` üründen gelir. Görsel kuralları (kapak, galeri) henüz
  denetlenmez; panelde not ve TODO var (Açık noktalar).
- **Revizyon (AC-2.2.1-04):** yalnızca `pending` revizyonda, yayındaki değerlere `changes` uygulanır
  (`revision-preview.ts`): ekranda onaydan sonra ziyaretçinin göreceği sayfa görünür.
  `highlightedFields` = `diffRevision(yayındaki, düzenlenmiş).changed_fields` (REVISION_FIELDS
  anahtarları). `changes` çalışma anında ayrıştırılır; tanınmayan anahtar ya da türü uymayan değer
  atlanır ve loglanır. Yan panelde "N alan değişti. Sayfada gösterilen alanlar 'Değişti'
  rozetiyle işaretli." ve altında alan adları (`shared/product-rules` `FIELD_LABELS`; `video_url`
  orada olmadığı için "Tanıtım videosu"). Sayfada gösterilmeyen bir alan (`platform`, `source`,
  `partner_id`, `technologies`) değiştiyse "Bazı değişen alanlar ürün sayfasında görünmüyor." notu.
- **Ürün ekibi gösterilmez:** `members` verilmez, `product_members` ve `ortak.users` okunmaz. Ekip
  adlarının ziyaretçiye görünürlüğü açık konu (Profil görünürlük izni, AGENTS.md · Açık konular).
- **Geri çekilme (AC-2.2.1-04):** `review-state.ts`. Ürün `pending_review` değilse ya da son revizyon
  `pending` değilse onay/ret butonları pasif ve bilgilendirme gösterilir. Kontrol yalnızca sayfa
  açılışında; canlı izleme yok (öneri: gerekirse T-020/T-021'de karar anında koşullu güncelleme
  zaten çakışmayı yakalar, ek olarak sayfa odaklanınca yenileme düşünülebilir).
- **Onay/ret butonları:** yalnızca yerleşim; işlev T-020 (onay) ve T-021 (geri çevirme) ile gelir.
- **Bağlantı kontrolü:** kayıtlı `check_status` / `checked_at` gösterilir; önizleme kontrolü
  yeniden çalıştırmaz (B-15).
- **Sprint:** Sprint alanı şemaya eklenene kadar gizli (PO kararı 7 Ara; T-013, T-018, T-019 için
  aynı). AC'den çıkarılmadı.

### Açık noktalar

| Önizleme parçası | Bekleyen                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Görsel kuralları | Zorunlu alan listesinde kapak ve galeri denetlenmiyor. T-058 kalan PR'ı (`GALLERY_LIMITS` ve `submission-checklist` → `shared/product-rules`) girince ayrı commit ile eklenecek. |
| Ekip             | Profil görünürlük izni kararı (AGENTS.md · Açık konular).                                                                                                                        |
| Video            | `ProductDetail` videoyu bağlantı olarak gösterir; sayfa içinde oynatma (embed) ortak bileşende yok.                                                                              |
