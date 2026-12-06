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
  taslağın ikinci kaydı (güncelleme) hata fırlatır. `canCreateProduct` ve `requireProductCreator` yazıldı
  (oturum kontrolü, Tech Lead onayı 5 Ara).
- `marketplace.create_draft_product` ve `update_draft_product`: imzalar Tech Lead yorumundan, şema PR'ında
  doğrulanacak (`rpc.ts` başındaki not). `npm run db:types` sonrası `rpc.ts`'teki yerel tip ve cast silinir.
- Slug biçimi (`SLUG_PATTERN`) Tech Lead onaylı; uzunluk (`SLUG_LIMITS`, 3–60) hâlâ karar bekleyen varsayım.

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
- Üye adları yalnızca aktif katılımcı listesinden eşlenir; sonradan pasifleşen ya da rolü kalkan üye
  "Ekip üyesi" görünür.
  Üye adlarını da döndüren bir fonksiyon gerekip gerekmediği Tech Lead'e soruldu.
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

Bekleyenler:

- **Migration gerekiyor** (`divizyon-veri`): `transfer_ownership(p_product_id, p_new_owner_id)`. Ad,
  parametreler ve dönüş tipi TAHMİNDİR (`team-rpc.ts` başındaki not). Beklenen: `security definer`,
  çağıran `auth.uid()`, ürünün üye satırları kilitli, çağıranın sahip ve hedefin üye olduğu denetlenir,
  `is_owner` tek işlemde yer değiştirir ve `activity_log`'a devir (kim, ne zaman, yeni sahip) yazılır
  (AC-1.7.2-03). Ürün başına tek sahip kuralı fonksiyonda korunur. Fonksiyon gelene kadar devir çalışmaz.
- Yeni sahibe bildirim (AC-1.7.2-03): kanal açık (AGENTS.md · Açık konular). Yeri
  `transferProductOwnership`'te `TODO(T-017)` ile işaretli.
- İşlem geçmişinin hangi ekranda ve kime gösterileceği açık; bu task yalnızca kaydın yazılmasını şart koşar.

## Revizyon (T-006 · US-1.1.5)

Yayındaki ürünün güncellemesi. `products`, `product_images` ve `product_links` her zaman **yayındaki**
sürümü tutar; güncelleme `product_revisions.changes` (jsonb) içinde onayı bekler. Ürün başına tek
açık (`draft` ya da `pending`) revizyon olur. Kararlar Tech Lead ile 5 Ara'da alındı.

### Sözleşme

- **`changes`:** yalnızca değişen alanları taşır. **Olmayan anahtar = değişmedi**; onayda yalnızca
  gelen anahtarlar yazılır. `null` "alan temizlendi" demektir.
- **Ad kümesi tek kaynak:** `revision-types.ts` · `REVISION_FIELDS`. `changes` anahtarları,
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
| `video_url`     | `products.video_url`           | `string \| null` (bu adımda `changes`'e girmez)                  |
| `technologies`  | `product_technologies` (tablo) | `string[]` (`technologies.code`, sırasız, tekrarsız, en fazla 5) |
| `images`        | `product_images`               | sonraki adım (`REVISION_FIELDS_NEXT_STEP`)                       |
| `links`         | `product_links`                | sonraki adım (`REVISION_FIELDS_NEXT_STEP`)                       |

### Dosya haritası

| Dosya                                                                 | İş                                                                                 |
| --------------------------------------------------------------------- | ---------------------------------------------------------------------------------- |
| `revision-types.ts`                                                   | Ad kümesi (`REVISION_FIELDS`), durum kodları, tipler                               |
| `revision-diff.ts`                                                    | `diffRevision`: yayındaki ve düzenlenmiş değerlerden `changes` ve `changed_fields` |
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
- **T-008 / T-009 (görsel, bağlantı, video):** görsel ve bağlantı revizyonu sonraki adımdır. `video_url`
  `changes`'e girdiğinde `toRevisionValues` güncellenmeli: şimdi yayındaki değeri veriyor (K-5).
  Bağlantılar sayfası yayındaki üründe kilitlidir (`edit-rules.ts`, `LockedNotice`).
- **T-024 (yayından kaldırma):** kaldırınca açık revizyon `cancelled` olur.
- **T-014 ve bağlantı silme:** olgunluk "Yayında" kuralı (canlı demo, App Store ya da Google Play
  bağlantısı) bağlantı silindiğinde de tekrar denetlenmeli.

### Bilinen sınırlar

- **K-8:** sözlükten kaldırılan bir teknoloji kodu formda seçenek olarak çıkmaz; kayıtta sessizce düşer
  ve `changes`'e "kaldırıldı" olarak girer.
