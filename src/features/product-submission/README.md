# product-submission

**Epic 1 · Ürün kaydı** — US-1.1.1 … US-1.7.2 (ADR v8 §1, §4.3, §4.4)

Ürün kaydı, Ürünlerim, taslak/otomatik kayıt, görseller, bağlantılar, ürün ekibi ve sahiplik, incelemeye gönderim.

Klasör `showcase` ile aynı düzende doldurulur:

```
components/   actions.ts   queries.ts   schemas.ts   types.ts
```

Başlamadan önce gerekenler:

- `marketplace` şeması (Tech Lead · 2 Ara hedefi kaçtı, yeni tarih belirlenecek) ve `npm run db:types`
- `lib/auth/permissions.ts` fonksiyonları (Tech Lead)
- Doğrulama kütüphanesi kararı (AGENTS.md · Açık konular)

## Taslak kaydı (T-002) · bekleyen bağımlılıklar

- `lib/auth/permissions.ts`: `requireProductMember` gövdesi (Tech Lead, şemaya bağlı). Yazılana kadar
  taslağın ikinci kaydı (güncelleme) hata fırlatır. `canCreateProduct` ve `requireProductCreator`
  `marketplace.can_create_product()` çağırır: oluşturma ölçütü "Çekirdek katılımcı listesi"dir (PO 10 Ara,
  AC-1.1.1-09; divizyon-veri #196). Buton, `/products/new` ve `saveDraft` aynı kuralı kullanır; listede
  olmayan kişi `PRODUCT_CREATOR_REQUIRED` mesajını görür. `create_draft_product`'ın 42501 +
  `hint = core_participant_required` hatası da aynı mesaja çevrilir (`actions.ts · toState`).
- `marketplace.create_draft_product` ve `update_draft_product`: imzalar Tech Lead yorumundan, şema PR'ında
  doğrulanacak (`rpc.ts` başındaki not). `npm run db:types` sonrası `rpc.ts`'teki yerel tip ve cast silinir.
- Slug biçimi (`SLUG_PATTERN`, `shared/product-rules/fields.ts`) Tech Lead onaylı; uzunluk (`SLUG_LIMITS`, 3–60) hâlâ karar bekleyen varsayım.

## Ürün ekibi (T-010 · US-1.3.1) · bekleyen bağımlılıklar

Dosyalar: `team-*.ts`, `components/ProductTeam*.tsx`, sayfa `app/(team)/products/[id]/team`.

- `divizyon-veri` fonksiyonları (Tech Lead, 5 Ara): `add_product_member`, `remove_product_member`,
  `leave_product`, `update_member_role` ve aktif katılımcı listesi. Parametre ve dönüş tipleri ile liste
  fonksiyonunun adı (`list_active_participants`) TAHMİNDİR (`team-rpc.ts` başındaki not). `npm run db:types`
  sonrası `team-rpc.ts`'teki yerel tip ve cast silinir.
- Fonksiyonların kural ihlallerinde döndüğü hata kodları belli değil; şimdilik yalnızca `23505` (mükerrer
  üye) ve `42501` (yetki) ayrı mesaja çevriliyor (`team-actions.ts · toMessage`).
- Aktif katılımcı listesi: 'program' uygulamasının 'katilimci' rolü (divizyon-veri #9) + `is_active = true`;
  Mentor ve Program Ekibi girmez. Süzme veritabanı fonksiyonundadır.
- Üye adları `ortak.users`'tan üye kimlikleriyle okunur (salt okuma, oturum açan herkes okur); aktif
  katılımcı listesinde olmayan üye de (Ürün Sahibi dahil) adıyla görünür (QA TS-F1.3-001, PO kararı).
  "Ekip üyesi" yalnızca ad okunamazsa görünür. Vitrin ve detay sayfasındaki gösterim değişmez.
- Düzenleme ekranından (`app/(team)/products/[id]/page.tsx`, T-003) bu sayfaya bağlantı T-003 tarafında
  eklenecek.

### Üyelik ve yetkiler (T-016 · US-1.7.1)

T-010'un ekranı ve action'ları üzerine kuruludur; yeni fonksiyon eklenmedi.

- Rol tabanlı izin matrisi yoktur (AC-1.7.1-02): görüntüleme ve rol güncelleme `requireProductMember`,
  üye ekleme/çıkarma `requireProductOwner` (AC-1.7.1-03). Taslak silme de `requireProductOwner`
  kullanır (`delete-actions.ts`, T-005).
- Ürün Sahibi kendini çıkaramaz ve ayrılamaz (AC-1.7.1-04): `removeTeamMember` sahip satırını,
  `leaveTeam` ise `isProductOwner` ile sahibi veritabanına gitmeden durdurur; fonksiyonlar da ayrıca engeller.
- Sahiplik devri T-017'dedir (US-1.7.2, aşağıda).
- Ekip fonksiyonları (`add_product_member`, `remove_product_member`, `leave_product`,
  `update_member_role`, `list_active_participants`) 6 Ara itibarıyla `database.types.ts`'te hâlâ yok;
  `team-rpc.ts`'teki tahmini tip ve cast duruyor. **Migration gerekiyor** (`divizyon-veri`).

### Sahiplik devri (T-017 · US-1.7.2)

Ekip sayfasında yalnızca Ürün Sahibi'ne görünen "Sahiplik devri" bölümü (`#sahiplik-devri`,
`components/ProductTeamTransfer.tsx`), action `team-actions.ts · transferProductOwnership`.

- Ürün Sahibi ekipteki başka bir üyeyi seçer, onay penceresinde yeni sahibin adını görür (AC-1.7.2-01).
  Sahibin "ayrılamazsınız" bilgisi bu bölüme bağlantı verir.
- Sunucu: oturum, `requireProductOwner`, hedefin ürün ekibinde olup sahip olmadığı, sonra tek veritabanı
  fonksiyonu. Yetkiler `is_owner`'dan okunduğu için devirden sonra kendiliğinden yeni sahibe geçer; eski
  sahip normal üye kalır, ürünün durumu ve bilgileri değişmez (AC-1.7.2-02).
- Hata olursa fonksiyon hiçbir şey yazmaz, mevcut sahip korunur; kullanıcıya iç hata metni gösterilmeden
  bilgi verilir (AC-1.7.2-04).
- Devir fonksiyonu: `transfer_product_ownership(p_product_id, p_new_owner_id, p_expected_owner_id)`
  ([veri #128](https://github.com/Divizyon/divizyon-veri/pull/128)). Mevcut sahip kimliği oturumdan
  alınır; başarı yalnızca `true` dönerse gösterilir. Devir `activity_log`'a aynı işlemde yazılır.

#### Yeni sahibe e-posta (AC-1.7.2-03)

Kanal e-posta (Ömer Faruk kararı, 12 Ara). Dosyalar: `transfer-notify.ts`, `transfer-email.ts`,
`transfer-proof.ts`, `team-rpc.ts · getOwnershipTransferRecipient`.

- Yalnızca devir `true` döndükten sonra, yanıttan sonra (`after`) gönderilir. Bildirim hatası devri geri
  almaz, yalnızca loglanır; adres loglarda maskelenir.
- Alıcı `get_ownership_transfer_recipient(p_product_id)` ile okunur
  ([veri #222](https://github.com/Divizyon/divizyon-veri/pull/222), sözleşme divizyon-veri
  `docs/marketplace/sahiplik-devri.md` · "Devir alıcısı"). Yalnızca sunucu, devri yapan adına imzalı
  kanıt başlığıyla (`x-marketplace-approval-proof`, purpose `ownership_transfer_recipient`) çağırır;
  adres istemciye dönmez. Satır yalnızca son devir 10 dakika içindeyse, alıcı hâlâ sahipse ve aktifse
  döner; boş sonuç bildirimin atlanması demektir, devrin başarısızlığı değil.
- Gönderici `shared/email` (Resend; production dışında `EMAIL_ALLOWLIST`), kanıt imzası `shared/proof`.
  `MARKETPLACE_APPROVAL_PROOF_KEY` yoksa bildirim atlanır, devir etkilenmez.

Bekleyen: işlem geçmişinin hangi ekranda ve kime gösterileceği açık (AGENTS.md · Açık konular); devir
kaydı yazılıyor, gösterimi o karara bağlı.

## Revizyon (T-006 · US-1.1.5)

Yayındaki ürünün güncellemesi. `products`, `product_images` ve `product_links` her zaman **yayındaki**
sürümü tutar; güncelleme `product_revisions.changes` (jsonb) içinde onayı bekler. Ürün başına tek
açık (`draft` ya da `pending`) revizyon olur. Kararlar Tech Lead ile 5 Ara'da alındı.

### Sözleşme

- **`changes`:** yalnızca değişen alanları taşır. **Olmayan anahtar = değişmedi**; onayda yalnızca
  gelen anahtarlar yazılır. `null` "alan temizlendi" demektir.
- **Ad kümesi tek kaynak:** `shared/revision/revision-fields.ts` · `REVISION_FIELDS`. `changes` anahtarları,
  `changed_fields` ve `rejected_fields` aynı adları kullanır; `products` alanlarında ad kolon adıdır.
  Bir ad eklenir ya da değişirse `apply_product_revision` ve `RejectionNotice` de güncellenir.
- **`REVISION_FIELDS` ile DB'deki `revision_fields()` aynı tutulmalı:** ikisi aynı ad kümesidir;
  biri değişirse diğeri de aynı PR'da (divizyon-veri) güncellenir. Birebir aynı ve aynı sırada
  (Tech Lead teyitli, 5 Ara).
- **`slug` ve `maturity` kümede yok:** slug yayındaki üründe salt okunur (PO kararı bekliyor; adres
  değişirse eski bağlantıların ne olacağı önce kararlaştırılmalı). Olgunluk ve ürün ekibi incelemesiz,
  anında yansır (`setPublishedMaturity`, ekip sayfası).
- **Sürüm:** revizyonun kendi `updated_at`'i. Kaydetme ve gönderim buna koşulludur; ürünün
  `updated_at`'i kullanılmaz.
- **Ö-2: `set_product_maturity` sürüm koşullu (`p_updated_at`, Tech Lead).** Olgunluk kaydı ürünün
  `updated_at`'ine koşulludur; `PublishedMaturityControl` sürümü gizli alanda (`product_updated_at`)
  taşır, başarıda dönen yeni sürümle günceller. Koşul tutmazsa üzerine yazılmaz, çakışma mesajı döner.
  Geri çekmede durum koşulu yeterlidir (sürüm yok).
- **Veritabanı fonksiyonları:** imzalar `lib/database.types.ts`'ten (`revision-rpc.ts` başındaki not).
  Koşul tutmazsa hata yok (Tech Lead teyitli, 5 Ara): save boş sonuç, submit ve
  `set_product_maturity` null, withdraw `false` döner. Hata kodları: 42501 oturum yok, 22023 geçersiz
  `changes`, 23514 olgunlukta bağlantısız "Yayında" (kilit mesajına eşlenir).
- **Taslak açık kalır:** taslak revizyonu atma ("vazgeç") yok; kullanıcı ona devam eder.
- **Geri çekme yalnızca `pending`:** `pending → withdrawn` son durumdur. Geri çekilen revizyonun
  değişiklikleri taşınmaz; sonraki revizyon yayındaki değerlerle başlar.

### Ad kümesi

| Anahtar         | Hedef                          | Değer tipi                                                       |
| --------------- | ------------------------------ | ---------------------------------------------------------------- |
| `name`          | `products.name`                | `string \| null`                                                 |
| `summary`       | `products.summary`             | `string \| null`                                                 |
| `description`   | `products.description`         | `string \| null` (Markdown)                                      |
| `category`      | `products.category`            | `string \| null` (`categories.code`)                             |
| `platform`      | `products.platform`            | `string \| null` (`platforms.code`)                              |
| `source`        | `products.source`              | `string \| null` (`sources.code`)                                |
| `partner_id`    | `products.partner_id`          | `uuid \| null` (`partners.id`)                                   |
| `support_email` | `products.support_email`       | `string \| null`                                                 |
| `video_url`     | `products.video_url`           | `string \| null` (bağlantılar ekranından; T-009)                 |
| `technologies`  | `product_technologies` (tablo) | `string[]` (`technologies.code`, sırasız, tekrarsız, en fazla 5) |
| `images`        | `product_images`               | `RevisionImage[]`, önerilen tam liste (T-008; aşağıya bkz.)      |
| `links`         | `product_links`                | `RevisionLink[]`, önerilen tam liste (T-009; aşağıya bkz.)       |

### Dosya haritası

| Dosya                                                                 | İş                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `revision-types.ts`                                                   | Revizyon durum kodları ve action tipleri                                           |
| `shared/revision/revision-fields.ts`                                  | Ad kümesi (`REVISION_FIELDS`) ve değer tipleri (inceleme tarafıyla ortak)          |
| `shared/revision/revision-diff.ts`                                    | `diffRevision`: yayındaki ve düzenlenmiş değerlerden `changes` ve `changed_fields` |
| `revision-schemas.ts`                                                 | Gizli alanlar, form verisinin doğrulamaya hazırlanması, `toRevisionValues`         |
| `revision-queries.ts`                                                 | Yayındaki değerler, açık revizyon, son geri çevrilen revizyon                      |
| `revision-form.ts`                                                    | Formun açılış değerleri ve görünüm (`edit` / `pending`)                            |
| `revision-rpc.ts`                                                     | Veritabanı fonksiyonu çağrıları                                                    |
| `revision-actions.ts`                                                 | `saveRevision`, `submitRevision`, `withdrawRevision`, `setPublishedMaturity`       |
| `components/PublishedProductEditor.tsx`                               | Ekran (sunucu bileşeni)                                                            |
| `components/ProductForm.tsx`                                          | `mode="revision"`                                                                  |
| `components/SubmitRevisionForm.tsx`, `WithdrawRevisionDialog.tsx`     | Gönderim ve geri çekme                                                             |
| `components/RevisionStatusNotice.tsx`, `PublishedMaturityControl.tsx` | Durum bildirimi, olgunluk                                                          |

### Diğer task'lar için

- **T-020 (onay):** Program Ekibi'nin onayı `apply_product_revision`'ı çağırır. Bu bir iç
  fonksiyondur: üretilen tiplerde görünse de ürün ekibi tarafı ASLA çağırmaz. Yalnızca `changes`'teki
  anahtarlar yazılır.
- **T-021 (geri çevirme):** `rejected_fields` `REVISION_FIELDS` adlarından seçilir. Ürün ekibi
  tarafında `RejectionNotice` kullanılır; revizyon için başlık `title` prop'uyla verilir.
- **T-008 (görsel):** geldi; bkz. "Görsel revizyonu". **T-009 (bağlantı, video):** geldi; bkz.
  "Bağlantı revizyonu". K-5 kapandı: `toRevisionValues` formda olmayan `images`, `links` ve
  `video_url`'i açık taslaktan taşır.
- **T-024 (yayından kaldırma):** kaldırınca açık revizyon `cancelled` olur.
- **T-014 ve bağlantı silme:** olgunluk "Yayında" kuralı (canlı demo, App Store ya da Google Play
  bağlantısı) bağlantı silindiğinde de tekrar denetlenmeli.

### Bilinen sınırlar

- **K-8:** sözlükten kaldırılan bir teknoloji kodu formda seçenek olarak çıkmaz; kayıtta sessizce düşer
  ve `changes`'e "kaldırıldı" olarak girer.

## Görseller (T-007 · US-1.2.1)

Kapak ve galeri görseli yükleme. Taslak ve Yayından Kaldırıldı ürünlerde doğrudan (Tech Lead, 5 Ara);
yayındaki üründe yükleme revizyona gider (bkz. "Görsel revizyonu", T-008). Sunucu incelemedeki ve
arşivlenmiş üründe yüklemeyi 409 ile reddeder.

### Akış

Tarayıcı → `POST /products/[id]/images` (XHR + FormData, istek başına tek dosya, B-14) →
`image-upload.ts · uploadProductImage`:

1. oturum (401) → `requireProductMember` (403) → ürün durumu (409)
2. istek biçimi (`image-schemas.ts`); kapak varsa / galeri doluysa dosya işlenmeden 409
3. `image-processing.ts · processImage` (sharp): ≤ 4 MB, sihirli bayt + sharp biçimi aynı, EXIF yönü
   uygulanır, kapakta seçilen alan (görselin içinde, 16:9, ≥ 1280×720) kırpılır, uzun kenar ≤ 2000 px,
   aynı biçimde yeniden kodlanır; üst veri (EXIF, konum) yazılmaz (422)
4. bucket'a yazma: `<product_id>/<uuid>.<uzantı>`, kullanıcının oturumuyla, upsert yok
5. `product_images` satırı. Eklenemezse yüklenen dosya silinir.

İşlem kaydı yazılmaz: Taslak/Yayından Kaldırıldı üründe görsel satırları ekip tarafından RLS ile
doğrudan yazılır, `activity_log` yalnızca DB fonksiyonlarından eklenir (ADR v8 §4.2 · Yazma yolları).

### Kurallar ve sabitler (`image-rules.ts`)

- **Boyut 4 MB** (Tech Lead, 5 Ara: Vercel 4,5 MB + FormData payı). AC-1.2.1-03 ve ADR 5 MB diyor;
  PO teyidi bekleniyor, karar değişirse yalnızca `MAX_IMAGE_BYTES` değişir.
- Kapak: tek (`product_images_one_cover_idx`), `position = 0`. Kapak değiştirme silme gerektirir (bkz. Görsel yönetimi).
- Galeri: `position` mevcut en büyük + 1 (1'den). `position`'da benzersizlik yok; istemci dosyaları
  sırayla gönderir. Üst sınır 8 (tetikleyici `23514`), alt sınır 2 gönderimde denetlenir.
- Bucket adı ve imzalı URL üretimi ortak: `shared/product-images` (T-056). İmza süresi 5 dk
  (`signed-urls.ts · SIGNED_URL_TTL_SECONDS`). ADR süre vermiyor; varsayım, Tech Lead'e soruldu.
- Yüklenen dosyanın `cacheControl`'ü aynı sabitten gelir: önbellek imza ömrünü aşmaz (ADR v8 §4.3).

### Kırpma

`react-easy-crop` (Tech Lead, 5 Ara). `components/CoverCropSelector.tsx` sarmalayıcıdır: dışarıya yalnızca
`CropArea` (orijinal, EXIF yönü uygulanmış görselin pikselleri) verir. Tarayıcıda kırpma ve canvas yok;
kırpmayı sunucu yapar. Yakınlaştırma, alan 1280 px genişliğin altına inmeyecek şekilde sınırlıdır.
UI kütüphanesi seçilince yalnızca bu bileşen değişir.

### Dosya haritası

| Dosya                                      | İş                                                      |
| ------------------------------------------ | ------------------------------------------------------- |
| `image-rules.ts`, `image-types.ts`         | Sabitler, saf kurallar ve tipler (istemci + sunucu)     |
| `image-schemas.ts`                         | FormData alanları ve doğrulaması                        |
| `image-processing.ts`                      | sharp ile denetim ve işleme (server-only)               |
| `image-upload.ts`                          | Yükleme akışı (server-only); route handler bunu çağırır |
| `image-queries.ts`                         | Görsel listesi; imzalama `shared/product-images`'ta     |
| `upload-client.ts`                         | Tarayıcı tarafı XHR, ilerleme, yanıt okuma              |
| `components/ProductImages.tsx`             | Yükleme alanı, sıralı kuyruk, kural metinleri           |
| `components/ImageUploadField.tsx`          | İlerleme çubuğu, hata, "Tekrar yükle"                   |
| `components/CoverCropSelector.tsx`         | 16:9 alan seçimi                                        |
| `app/(team)/products/[id]/images/route.ts` | İnce route handler                                      |

Yükleme sürerken `ProductEditPanel` "Taslak Kaydet"i kilitler (`ProductForm · saveBlocked`).

## Görsel yönetimi (T-008 · US-1.2.1 · AC-1.2.1-05)

Taslak ve Yayından Kaldırıldı üründe (yükleme ile aynı kural, `canUploadImages`) önizleme, silme,
kapak değiştirme ve galeri sırası. Action'lar `image-actions.ts`'te; ekran `ProductImages.tsx`.

- **Silme (`deleteProductImage`):** oturum → `requireProductMember` → ürün durumu → önce
  `product_images` satırı, sonra Storage dosyası (Storage kayıtlı dosyanın silinmesine izin vermez).
  Dosya silinemezse satır silinmiş kalır, hata kaydedilir; sahipsiz dosya temizliği açık konu
  (AGENTS.md · Açık konular). Görsel zaten silinmişse başarı döner (mükerrer tıklama).
- **Kapak değiştirme:** kapak silinir, yükleme alanı yeniden açılır; yeni kapak yüklenir.
- **Galeri sırası (`reorderGallery`):** "Öne al / Geri al" düğmeleri (sürükle-bırak için paket
  gerekir, seçilmedi). Her tıklamada tüm galeri sırası `marketplace.reorder_product_images`
  (divizyon-veri #116) ile tek işlemde kaydedilir: fonksiyon ürünü ve galeri satırlarını kilitler,
  kümenin mevcut galeriyle aynı olduğunu denetler ve sıraları 1'den ardışık yazar. Uygulamanın
  `product_images` üzerinde UPDATE izni yoktur. `true` başarı; `null` (ürün durumu ya da galeri başka
  oturumda değişmiş) olursa güncel galeri okunup ekrana döner ve tekrar deneme mesajı gösterilir.
  Sıra kaydedilirken seçilen dosyalar kuyrukta bekler; yükleme sürerken sıra değiştirilemez.
  RPC tipi ortak dev'den üretilen `lib/database.types.ts` dosyasından gelir. Yeni galeri görselinin
  sırasını veritabanı tetikleyicisi atar (sona ekler).
  Silmeden sonra sıralarda boşluk kalabilir; görüntüleme sıraya göre yapılır.
- **Eksik kontrolü (`checkImagesComplete`):** kapak yoksa ya da galeri 2'nin altındaysa ekranda
  "İncelemeye göndermeden önce" uyarısı. **Gönderimin sunucuda engellenmesi T-014'te** (incelemeye
  gönderme akışı henüz yok): gönderim action'ı bu kuralı ürünün görselleriyle çağırmalı.
- İşlem kaydı yazılmaz (yükleme ile aynı gerekçe).

## Görsel revizyonu (T-008 · AC-1.2.1-07)

Yayındaki üründe kapak ve galeri değişikliği vitrine doğrudan yansımaz; taslak revizyonun
`changes.images` listesine yazılır, Program Ekibi onayıyla canlıya geçer (ADR v8 §4.4). Sözleşme:
divizyon-veri · `docs/marketplace-gorsel-revizyon.md` (migration `20261210000000_marketplace_gorsel_revizyon.sql`).

- **Biçim:** `changes.images` önerilen TAM listedir: `[{ storage_key, kind, position }]`, korunan
  dosyalar dahil; imzalı URL ve satır id gönderilmez. Kanonik sıra: kapak 0, galeri 1'den ardışık.
  Liste yayındakiyle aynıya dönerse `images` anahtarı çıkarılır. Taslakta eksik liste kaydedilebilir;
  gönderimde 1 kapak ve 2–8 galeri gerekir (uygulama ve DB `22023`).
- **Yükleme:** aynı route (`image-upload.ts · uploadRevisionImage`). Dosya yeni uuid ile bucket'a yazılır,
  `product_images`'a SATIR EKLENMEZ; önerilen listeye eklenip `save_product_revision` ile kaydedilir.
  Kayıt olmazsa yüklenen dosya silinir. İstek, istemcinin bildiği taslak sürümünü
  (`revision_updated_at`) taşır.
- **Silme ve sıra:** `revision-image-actions.ts` listeyi günceller ve kaydeder. Kaldırılan dosya
  Storage'dan **silinmez** (Tech Lead, 9 Ara: genel temizlik ayrı iş; yalnızca kaydedilemeyen yeni
  yükleme telafi olarak silinir).
- **Birleştirme:** `save_product_revision` `changes`'i tamamen değiştirir. Görsel kaydı taslağın diğer
  anahtarlarını, metin formunun kaydı (`saveRevision`) taslaktaki `images`'ı korur.
- **Sürüm:** form ve görsel bölümü aynı revizyon sürümünü paylaşır (`PublishedRevisionWorkspace`). Görsel
  yüklenirken form kaydı kilitlidir. Kayıt, istemcinin bildiği TAM sürüme koşulludur (metin eşitliği;
  mikrosaniye farkı da çakışmadır). Çakışmada sürüm devralınmaz; kullanıcı sayfayı yeniler.
- **İncelemede:** görseller yalnızca gösterilir; Storage kuralı da yüklemeyi reddeder.
- **Görünürlük:** ürün ekibi revizyon dosyalarını imzalı URL'le görür (`requireProductMember` sonrası).
  Vitrin `public_product_images` (yalnızca canlı satırlar) okur; ret, geri çekme ve kaldırma canlı listeyi
  değiştirmez.
- **Ad kümesi:** `images` `shared/revision`'da etkin alandır (Tech Lead onayı, 9 Ara): `RevisionImage`
  tipi `revision-fields.ts`'te, kanonik sıra ve fark `revision-diff.ts`'te. Ürün ekibinin düzenleme
  kuralları (biçim doğrulama, ekle/çıkar/sırala) `revision-images.ts`'tedir.

| Dosya                                       | İş                                                           |
| ------------------------------------------- | ------------------------------------------------------------ |
| `revision-images.ts`                        | Saf kurallar: biçim doğrulama, ekle/çıkar/sırala             |
| `revision-image-save.ts`                    | Bağlam (durum, kilit, sürüm) ve listenin kaydı (server-only) |
| `revision-image-actions.ts`                 | Silme ve galeri sırası action'ları                           |
| `components/PublishedRevisionWorkspace.tsx` | Görsel bölümü + form, ortak revizyon sürümü                  |

### T-008'de kalanlar

- **AC-1.2.1-06 · vitrinde gösterim:** herkese açık görsel görünümü
  (`marketplace.public_product_images`) ortak dev'de hazır. İmzalı URL üretimi `shared/product-images`'a
  taşındı (T-056); kart kapağı T-029'da, detay galerisi T-027'de bağlanacak.

## Bağlantı revizyonu (T-009 · AC-1.2.2-06)

Yayındaki üründe bağlantı ve tanıtım videosu değişikliği vitrine doğrudan yansımaz; taslak revizyonun
`changes.links` ve `changes.video_url` anahtarlarına yazılır, Program Ekibi onayıyla canlıya geçer
(ADR v8 §4.4). DB tarafı divizyon-veri'de bekliyor (aşağıya bkz.).

- **Biçim:** `changes.links` önerilen TAM listedir: `[{ link_type, title, url }]`, her türden en fazla 1,
  korunan bağlantılar dahil; kanonik sıra `LINK_TYPES`. Kontrol sonucu (`check_status`) listede
  tutulmaz. Liste yayındakiyle aynıya dönerse anahtar çıkarılır. Doğrulama:
  `shared/revision/revision-links-schema.ts`.
- **Ekran:** `/products/[id]/links` yayındaki üründe `PublishedProductLinks` ile açılır: taslaktaki
  öneri, yoksa yayındaki liste. Güncelleme incelemedeyse kilitli (`LockedNotice mode="revision"`).
  Gönderim ürün sayfasındaki "İncelemeye Gönder" iledir.
- **Kontrol (B-15):** ekrandaki kontrol (`checkRevisionLinks`) önerilen listeyi canlı kontrol eder,
  sonucu SAKLAMAZ (önerilen bağlantı `product_links`'te değil). Aynı tür ve adresteki bağlantı yayındaki
  sonucunu gösterir.
- **Gönderim:** `changes.links` varsa en az 1 Canlı Demo, App Store ya da Play Store bağlantısı
  olmalı ve en az birine erişilebilmeli (`submitRevision`). Bağlantı değişmediyse kontrol yapılmaz.
- **Onay kanıtı (T-020):** `get_revision_candidate` revizyon `links` öneriyorsa önerilen listeyi,
  önermiyorsa kayıtlı bağlantıları döner; kanıt onaydan sonra geçerli olacak bağlantıyla alınır.
- **Birleştirme:** bağlantı kaydı taslağın diğer anahtarlarını, metin formu ve görsel bölümü taslaktaki
  `links` ve `video_url`'i korur.

| Dosya                                  | İş                                                           |
| -------------------------------------- | ------------------------------------------------------------ |
| `revision-links.ts`                    | Saf kurallar: geçerli öneri, birleştirme, ekran görünümü     |
| `revision-links-save.ts`               | Bağlam (durum, kilit, sürüm) ve önerinin kaydı (server-only) |
| `links-actions.ts`                     | `saveProductLinksRevision`, `checkRevisionLinks`             |
| `components/PublishedProductLinks.tsx` | Yayındaki ürünün bağlantılar ekranı (sunucu bileşeni)        |
| `components/ProductLinksForm.tsx`      | `revision` prop'u: revizyon kaydı ve kontrolü                |

### DB sözleşmesi (divizyon-veri #193)

Sözleşme: divizyon-veri · `docs/marketplace/baglanti-revizyonu.md` (migration
`20261211066000_marketplace_baglanti_revizyonu.sql`; #189'dan sonra yeniden üretilebilir). Migration
`dev`'e çıkana kadar `save_product_revision` `links` anahtarını 22023 ile reddeder.

- `revision_fields()` sonuna `'links'` (uygulamadaki `REVISION_FIELDS` ile aynı sıra).
- Bağlantı ve video kuralı taslak yoluyla tek yerde: `check_link_list` (tür `link_types`'ta ve
  tekrarsız, başlık 1–60, HTTPS, en fazla 2048) ve `check_video_url` (YouTube/Loom saklama biçimi,
  `null` = kaldır). Hata 22023.
- `submit_product_revision`: `links` varsa en az 1 `live_demo` / `app_store` / `play_store` (22023).
  Uygulama bunu ve erişimi gönderimden önce denetler; 22023 mesajı `changes` anahtarlarından seçilir.
- `apply_product_revision`: `product_links` önerilen listeyle değiştirilir; adresi aynı kalan satırın
  `check_status` / `checked_at`'i korunur. Onay kanıtı apply'dan sonra denetlenir (önerilen adres);
  kanıtı alınan bağlantı `check_status = 'ok'`, `checked_at` = karar anı olur.

## Eksik kontrol listesi ve incelemeye gönderim (T-013 · US-1.5.1, T-014 · US-1.5.2)

Taslak üründe düzenleme ekranının üstünde canlı kontrol listesi, altında "İncelemeye Gönder".

- **Kurallar (`shared/product-rules/submission-checklist.ts`, saf; forma özel parçalar `submission-checklist.ts`'te):** Ad, özet, açıklama, kategori, platform, kaynak,
  sayfa adresi (zorunluluk ve sınırlar `shared/product-rules/fields.ts`'ten, `schemas.ts` yeniden
  dışa açar); en az bir çalışan Canlı Demo, App Store
  ya da Play Store bağlantısı; kapak ve en az 2 galeri görseli; en az 1 ürün ekibi üyesi ve tüm
  üyelerin proje rolü seçilmiş (AC-1.3.1-02; Ürün Sahibi rolsüz eklendiği için rolünü seçene kadar
  madde eksiktir). Kaynak `partner_project` ise partner zorunludur; başka kaynakta madde listede
  yoktur. Kaynak `sprint_case` ise sprint zorunludur (AC-1.5.1-01; PO 10 Ara, divizyon-veri #189);
  başka kaynakta madde listede yoktur. Liste yalnız seçimi arar; sprintin başlamış olması formdaki
  listeyle (T-001) ve DB'de denetlenir. `sprint_id` taslakta sayı, listede metindir
  (`toChecklistFields`). Partner yayın onayı listede yok (yayımlama adımında · AC-2.3.1-01).
  Durumlar `done`, `missing`, `invalid`, `pending`; bağlantı kontrol edilmemişse ya da görsel
  yükleniyorsa `pending`, tamam sayılmaz (AC-1.5.1-02).
- **Formda partner alanı (T-001):** her kaynakta görünür. Kaynak `partner_project` iken etiket
  "Partner" olur, `aria-required` ve listedeki mesajla aynı açıklama alana bağlanır (HTML `required`
  yok: eksik taslak kaydedilebilir); diğer kaynaklarda "Partner (isteğe bağlı)" kalır.
- **Ekran (`ProductEditPanel`):** liste formun o anki değerleriyle (`ProductForm.onFieldsChange`),
  görsellerin güncel hâliyle (`ProductImages.onImagesChange`) hesaplanır. Alan maddesi tıklanınca
  alana kaydırır, odaklar ve kırmızı çerçeve + açıklama gösterir (alan id'si addan farklıysa
  `checklistElementId`: sprint → `id="sprint"`); görsel maddesi görseller bölümüne,
  bağlantı ve ekip maddeleri ayrı sayfalara gider (ekip: `?focus=team`, "Üye ekle" vurgulanır).
  Geri çevrilmiş taslakta `rejected_fields` alanları değiştirilene kadar kırmızıdır (AC-1.5.2-04).
- **Gönderim (`submitProduct`):** oturum → `requireProductMember` → imza anahtarı yoksa RPC
  çağrılmadan "İncelemeye gönderim şu anda kullanılamıyor" → kayıtlı ürün okunur (taslak ve
  `updated_at` formdakiyle aynı METİN olmalı; DB değeri aynen kullanılır, `Date` mikrosaniyeyi
  kaybeder) → Canlı Demo ve mağaza bağlantıları yeniden kontrol edilip `record_link_check` ile
  kaydedilir (B-15) → liste kayıtlı veriyle yeniden çalışır; eksikte maddeler ve alan hataları döner
  (AC-1.5.2-02) → doğrulanan ilk demo/mağaza bağlantısı imzalanır ve `submit_product`
  `x-marketplace-submission-proof` başlığıyla çağrılır (`submission-proof.ts`, `submission-rpc.ts`).
  Yeni sürüm dönerse Program Ekibi'ne e-posta `after()` ile gönderilir ve sayfa `?notice=submitted` ile açılır
  (AC-1.5.2-03); `null` dönerse ya da sürüm tutmazsa sayfa güncel durumla `?notice=submit_stale`
  ile açılır. Kaydedilmemiş değişiklik ya da süren yükleme varken buton pasiftir.
- **Geri çekme (`withdrawSubmission`):** kilitli ekranda "Başvuruyu Geri Çek" ve onay penceresi
  (`WithdrawSubmissionForm`). Anahtar ve başlık gerekmez; sayfanın DB'den okuduğu `updated_at` aynen
  iletilir. Başarıda `?notice=withdrawn` (AC-1.5.2-05), `null` dönerse "bu arada sonuçlandı"
  (`?notice=withdraw_stale` · AC-1.5.2-06).
- **İmza sözleşmesi:** divizyon-veri `docs/marketplace/urun-gonderimi.md` (#125). Mesaj: önek,
  kullanıcı, ürün, sürüm, bağlantı türü, son geçerlilik (şimdi + 30 sn), adres; LF ile. Anahtar
  `MARKETPLACE_SUBMISSION_PROOF_KEY` (Vault: `marketplace_submission_proof_key`, aynı değer), en az
  32 bayt; loglara ve istemciye girmez.
- **Ortam değişkenleri:** `MARKETPLACE_SUBMISSION_PROOF_KEY` `lib/env.ts` · `optionalServerEnv()`
  ile, `REVIEW_NOTIFY_EMAIL` (Program Ekibi grup adresi) ve diğer e-posta değişkenleri
  `shared/email/email-config.ts` ile istek anında, yalnızca sunucuda okunur; `required()` değildir,
  CI ve yerel build değersiz çalışır (Tech Lead onayı, 7 Ara).
- **E-posta bildirimi (`submission-notify.ts`, `submission-email.ts`):** yalnızca `submit_product`
  yeni sürüm döndürünce; `shared/email` (Resend) ile `REVIEW_NOTIFY_EMAIL` grup adresine düz metin
  gider, production dışında `EMAIL_ALLOWLIST` uygulanır. Adres boşsa atlanır ve adres içermeyen
  uyarı yazılır; hata geçişi geri almaz, adres loglarda maskelenir. Slack kaldırıldı (12 Ara).
- **Görseller okunamazsa:** form açık kalır, hata görsel bölümünde görünür (#49); listede görsel
  maddeleri "okunamadı" olarak bekler, eksik denmez.

### Bekleyen bağımlılıklar

- **Üretilen tipler:** `submit_product` ve `withdraw_product_submission` `database.types.ts`'e henüz
  girmedi; `submission-rpc.ts` imzaları divizyon-veri SQL'inden alınmış yerel tiple çağırır.
  `npm run db:types` sonrası yerel tip kaldırılır.
- **Uçtan uca deneme:** anahtar Vault'ta ve Vercel `Preview / dev`'de. #64 `dev`'e birleşip dağıtım
  hazır olunca Tech Lead ile sentetik ürünle Taslak → İnceleme Bekliyor → Taslak denenecek. Yerelde
  anahtar yoksa gönderim kapalıdır.
- **`.env.example`:** iki değişkenin satırları DevOps tarafından eklenecek.
- **Yayından Kaldırıldı üründe yeniden gönderim (US-2.5.2):** kapsamı PO'ya soruldu; liste ve buton
  şimdilik yalnızca taslakta.
- **Platform çoklu seçim:** PO platformu çoklu seçim (en az 1) istedi; `products.platform` tek
  kolon olduğu için şema değişikliği gerekiyor, Tech Lead'e soruldu. Liste şimdilik tek değeri
  denetler.
- **Kaynak kodu:** partner kuralı `sources` sözlüğünde `partner_project` kodunu bekler; dev'de
  sözlük boş.
- **Yerleşim:** PO masaüstünde formun yanında sabit panel istedi; CSS yaklaşımı seçilmediği için
  liste formun üstünde açılır-kapanır kutudur.

## Sprint alanı (T-001 · divizyon-veri #189, 072000)

- Formda `id="sprint"`, `name="sprint_id"` select'i yalnız kaynak `sprint_case` iken görünür; kaynak
  değişince seçim temizlenir. Liste `shared/sprints` · `listStartedSprints` (başlamış sprintler, aktif
  en üstte). Liste okunamazsa kayıtlı değer gizli alanla korunur.
- `p_sprint_id` her `create_draft_product` / `update_draft_product` çağrısında gider: DB'de
  `default null` olduğu için gönderilmezse kayıtlı sprint silinir. Yerel tip `rpc.ts`'te;
  `npm run db:types` yenilenince kaldırılacak.
- Sprint revizyon alanıdır (`REVISION_FIELDS`: `source` ile `partner_id` arasında, tür `id`).
- Hatalar: sprint kaynaklı 23514 DB mesajından ayrılır (`schemas.ts` · `sprintViolation`): kayıtta
  sprint alanına "Seçilen sprint geçerli değil…", gönderimde "Sprint zorunludur…".
- Kontrol listesi maddesi ve `checkProductSubmission` T-013'tedir (bu PR'da yok). Kuyrukta revizyon
  satırı yayındaki sprinti gösterir (karar, 10 Ara).
