# review

**Epic 2 · İnceleme ve yayın** — US-2.1.1 … US-2.5.3 (ADR v8 §1, §4.4, §4.8)

İnceleme kuyruğu, önizleme (`@/shared/product-detail`), yayımlama, geri çevirme, yayından kaldırma, arşiv.

Klasör `showcase` ile aynı düzende doldurulur:

```
components/   actions.ts   queries.ts   schemas.ts   types.ts
```

## İnceleme kuyruğu (T-018 · US-2.1.1)

Rota: `src/app/(program)/review/page.tsx` (`/review`).

### İki kaynaklı kuyruk sözleşmesi

- **Yeni başvurular:** `marketplace.products` (`status = 'pending_review'`, `is_deleted = false`).
- **Güncelleme başvuruları:** `marketplace.product_revisions` (`status = 'pending'`) ve ilişkili silinmemiş `marketplace.products` satırı; kayıt durumu sütununda **"Güncelleme incelemede"** belirteciyle gösterilir.
- **Sıralama:** İki kaynak birleştirilir ve gönderim tarihine (`submitted_at`, boşsa `updated_at`) göre en eskiden en yeniye sıralanır.
- **Filtreler:** Durum (`status=pending_review` | `revision`), Kaynak (`source=<sources.code>`) ve Ürün Sahibi (`owner=<user_id>`) değerleri URL arama parametrelerinde tutulur. Geçersiz değerler `queue-schemas.ts` içinde yok sayılır (`owner` UUID biçiminde olmalı).
- **Ürün Sahibi (PO kararı 7 Ara · AC-2.1.1-03 / AC-2.1.1-04):** AC'deki "başvuran ekip" sütunu ve "ekibe göre" filtresi Ürün Sahibi'ne göre çalışır. Sahip `marketplace.product_members` (`is_owner = true`) üzerinden bulunur, ad-soyadı `ortak.users` (`name`, `surname`) tablosundan okunur. Filtre seçenekleri, durum ve kaynak filtrelerinden geçen kuyruk satırlarının sahiplerinden üretilir (sahip filtresinden önce; seçili sahip listede kalır) ve ada göre sıralanır.
- **Önizleme bağlantısı (T-019, #66):** Satır bağlantısı `/review/[id]` (`id = product.id`); ürün başına en fazla bir açık `pending` revizyon olduğu için tek rota hem yeni başvuruyu hem güncelleme başvurusunu açar.

### Dosya haritası

| Dosya                               | İş                                                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `queue-types.ts`                    | Kuyruk satırı, başvuru türü, filtre ve kaynak seçenek tipleri                                                                      |
| `queue-schemas.ts`                  | URL `searchParams` çalışma anı doğrulaması (`parseReviewQueueFilter`)                                                              |
| `queue.ts`                          | İki kaynağın birleştirilmesi, filtrelenmesi, en eskiden yeniye sıralanması, Ürün Sahibi seçenekleri ve `/review/[id]` link üretimi |
| `queue-queries.ts`                  | Sunucu tarafı okuma (`listReviewQueue`, `select('*')` kullanılmaz)                                                                 |
| `components/ReviewQueueSection.tsx` | Yetki kontrolü (`requireProgramTeam`) + sorgu + hata / boş durum / tablo                                                           |
| `components/ReviewQueueFilters.tsx` | URL tabanlı `GET` filtre formu                                                                                                     |
| `components/ReviewQueueTable.tsx`   | Kuyruk tablosu                                                                                                                     |

### Notlar

- **Sprint (AC-2.1.1-03 / AC-2.1.1-04 · TS-F2.1-005, 008):** PO kararı 10 Ara ile gizleme kalktı. Sütun ürünün `sprint_id`'sini (revizyon satırında yayındaki ürünün değerini) başlamış sprint listesindeki etiketle gösterir, değer yoksa `—`. Filtre `sprint=<ortak.sprints.id>`; seçenekler ürün formuyla aynı liste (`shared/sprints` · `listStartedSprints`, aktif en üstte, Tech Lead 10 Ara). Filtre yokken sprint bilgisi olmayan satırlar da görünür. Listede olmayan kimlik ya da okunamayan liste: filtre yok sayılır, seçim devre dışı kalır.
- **`ortak.users` okuma izni:** Program Ekibi rolü `ortak.users` satırlarını okuyamazsa kuyruk kırılmaz, hata loglanır; Ürün Sahibi sütununda `—`, filtre seçeneğinde "Adı görüntülenemiyor" gösterilir ve filtre sahip kimliğiyle çalışmaya devam eder.

### Bağımlılıklar

- **`requireProgramTeam()` (`lib/auth/permissions.ts` · Tech Lead):** Gövdesi #57 ile dev'de; testlerde taklit edilir.
- **T-019 rotası:** `/review/[id]` sayfası #66 ile dev'de. Kuyruktan detaya geçiş ortak dev'de Program Ekibi oturumuyla doğrulandı (Yankı, 9 Ara).
- **Sonraki işler:** Durum geçişleri (T-020 / T-021) koşullu güncellemeyle yapılır (`updated_at`) — ADR v8 §4.4.

## İnceleme önizlemesi (T-019 · US-2.2.1)

Route: `/review/[id]` (`id` = `products.id`), kod `preview/` alt klasöründe. Kart ve ürün sayfası
vitrinle aynı ortak bileşenlerdir (T-058 PR1, #71): `shared/product-card/ProductCard` ve
`shared/product-detail/ProductDetail`. Feature'lar arası import yok; `shared/`'a dokunulmadı.

- **Yetki:** `getReviewPreview` her okumadan önce `requireProgramTeam()`'i çağırır (AC-2.2.1-02;
  gövdesi #57'de, testte taklit edilir). Önizleme hiçbir şey yazmaz, sayfa indekslenmez.
- **Okuma:** vitrin görünümleri değil, ana tablolar okunur (görünümler yalnızca yayındaki ürünleri
  içerir): `products` (`id, slug, name, summary, description, category, platform, source,
partner_id, support_email, status, maturity, updated_at, video_url`), gömülü `product_links`,
  `product_images`, `product_technologies`, `product_members(project_role)`; yayındaki üründe en son `product_revisions`
  (`id, status, submitted_at, changes`); bağlantı etiketleri için `link_types`; yayına çıkacak değerlerle
  platform etiketi (`platforms.label`) ve partner adı (`partners.name`). `source` ve teknolojiler
  ekranda gösterilmez, yalnızca revizyon karşılaştırması için okunur.
  Hedef tasarımdaki `get_review_item` RPC'si dev'de yok (envanter v2.1); gelince okumalar onunla
  değiştirilir.
- **dev'de RLS teyidi bekliyor:** Program Ekibi'nin `pending_review` ürünü ve `pending` revizyonu
  okuyabildiği teyitli. `product_members` okumasını Yankı ortak dev'de Program Ekibi oturumuyla
  doğruladı (9 Ara). `product_images`, `product_links` ve `product_technologies` için Program Ekibi
  okuması teyitli değil; izin yoksa RLS satırları süzer ve liste boş döner, hata vermez. `product_members` 0 satır dönerse ekip maddesi
  "okunamadı" gösterir: her üründe bir Ürün Sahibi olduğu için 0 satır "üye yok" olamaz.
- **Platform ve partner (#81):** `ProductDetail`'e `platform_label` ve `partner_name` verilir;
  vitrindeki gibi okunamazsa loglanır ve satır çizilmez. Program Ekibi okuması için `platforms` ve
  `partners` RLS'i dev'de teyit bekliyor.
- **Kart:** `ProductCard` önizlemede bağlantısız `<div className="card">` içinde çizilir.
- **Ürün sayfası:** `ProductDetail`'e `images`, `links`, `video_url` ve `support_email` verilir.
- **Galeri:** `requireProgramTeam()` sonrası `storage_key`'ler `shared/product-images`
  `signStorageKeys(supabase, keys)` ile kullanıcının oturumuyla imzalanır (#75). Kapak ve galeri tek
  listede, ürün düzenleme sayfasıyla aynı sırada: kapak önce, galeri `position` sırasıyla. İmza
  üretilemeyen görsel `url: null` kalır ve çizilmez.
- **Revizyon görselleri (AC-1.2.1-07, #79):** bekleyen revizyonda `changes.images` varsa önerilen
  TAM liste (`shared/revision` `RevisionImage`; kapak 0, galeri 1'den) gösterilir, yoksa ya da
  geçersizse (`parseRevisionImages`, atlanır ve loglanır) yayındaki `product_images`. İmzalama aynı
  yoldan, `requireProgramTeam()` sonrası: korunan dosya canlı satırın `id`'sini, yeni dosya
  `storage_key`'ini kimlik olarak taşır; kaldırılan dosya imzalanmaz. Fark `diffRevision` ile kanonik
  biçimde hesaplanır: yalnızca sıra numarası boşluğu değişiklik sayılmaz. Değiştiyse görsel bölümü
  'Değişti' rozeti alır; kontrol listesinin kapak ve galeri maddeleri önerilen listeye göre çalışır.
  Kapanmış revizyonun görselleri uygulanmaz: geri çevrilmiş (`rejected`) ya da geri çekilmiş veya
  arşivde taslağa dönmüş (`draft`).
  **dev'de teyit bekliyor (Yankı):** Program Ekibi oturumuyla `product_images` okuması ve önerilen
  (henüz `product_images`'ta satırı olmayan) dosyaların imzalanabilmesi. `product_images` RLS ile
  süzülürse yayındaki liste boş görünür ve görseller yanlışlıkla "değişti" sayılır.
- **Kontrol listesi:** `shared/product-rules` `buildSubmissionChecklist` (#77), ürün ekibinin
  gönderim değerlendirmesiyle aynı: zorunlu alanlar, partner (kaynak "Partner projesi" ise),
  çalışan demo ya da mağaza bağlantısı, kapak, en az 2 galeri görseli, ekip ve proje rolleri.
  Alanlarda ilk başvuruda kayıttaki, bekleyen revizyonda düzenlenmiş (yayına çıkacak) değerler
  denetlenir; görseller de bekleyen revizyonda önerilen listeden gelir. `slug`, bağlantılar ve ekip
  kayıttan gelir. `checklist.ts` maddeleri Program
  Ekibi görünümüne çevirir: düzenleme hedefi (`target`: `/products/…`, `?focus=team`, görsel
  çapası) sunucuda atılır; alan mesajları olduğu gibi kalır, bağlantı, görsel ve ekip mesajları
  ürün ekibine talimat ("ekleyin", "sayfasından seçin") yerine durum bildiren nötr metinle
  değiştirilir. Panelde her madde için ad, durum (Tamam / Eksik / Hatalı / Bekliyor) ve mesaj var.
- **Revizyon (AC-2.2.1-04):** yalnızca `pending` revizyonda, yayındaki değerlere `changes` uygulanır
  (`revision-preview.ts`): ekranda onaydan sonra ziyaretçinin göreceği sayfa görünür.
  `highlightedFields` = `diffRevision(yayındaki, düzenlenmiş).changed_fields` (REVISION_FIELDS
  anahtarları). `changes` çalışma anında ayrıştırılır; tanınmayan anahtar ya da türü uymayan değer
  atlanır ve loglanır. Yan panelde "N alan değişti. Sayfada gösterilen alanlar 'Değişti'
  rozetiyle işaretli." ve altında alan adları (`shared/product-rules` `FIELD_LABELS`; `video_url`
  orada olmadığı için "Tanıtım videosu"). Sayfada görünmeyen bir alan değiştiyse "Bazı değişen
  alanlar ürün sayfasında görünmüyor." notu. Görünmeyen alanlar (`fieldsNotOnPage`): `source` ve
  `technologies` her zaman; `platform` etiketi yoksa, `partner_id` partner adı yoksa (partner
  kaldırıldı ya da okunamadı), `images` hiçbir görselin imzalı URL'si yoksa (`ProductDetail` görsel
  bölümünü ve rozetini çizmez). Görsellerin bir kısmı gösterilemiyorsa yan panelde ayrı bir not çıkar.
- **Ürün ekibi gösterilmez:** `members` verilmez. `product_members`'tan yalnızca `project_role`
  okunur (kontrol listesi için sayı); ad, `is_owner` ve `ortak.users` okunmaz. Ekip adlarının
  ziyaretçiye görünürlüğü açık konu (Profil görünürlük izni, AGENTS.md · Açık konular).
- **Geri çekilme (AC-2.2.1-04):** `review-state.ts`. Ürün `pending_review` değilse ya da son revizyon
  `pending` değilse onay/ret butonları pasif ve bilgilendirme gösterilir. Kontrol yalnızca sayfa
  açılışında; canlı izleme yok. Karar anında DB koşullu günceller: arada durum ya da sürüm
  değiştiyse "Başvuru artık incelemeye açık değil" gösterilir ve sayfa yenilenir.
- **Onay/ret butonları:** T-020/T-021 karar action'larına (`decision/actions.ts`) bağlı; aşağıda
  "Onay ve geri çevirme" bölümü.
- **Bağlantı kontrolü:** kayıtlı `check_status` / `checked_at` gösterilir; önizleme kontrolü
  yeniden çalıştırmaz (B-15).
- **Sprint (AC-2.2.1-03):** PO kararı 10 Ara ile gizleme kalktı. Yalnız kaynak `sprint_case` ise
  `shared/sprints` (`listStartedSprints` → `withSprintLabels`) ile form ve kuyrukla aynı biçimde
  okunur ve `ProductDetail`'de `Sprint` satırı olarak gösterilir; revizyonda değiştiyse `Değişti`
  rozeti alır, etiket yoksa yan panelde görünmeyen alan notu çıkar.

### Açık noktalar

| Konu                         | Bekleyen                                                                                                                                          |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Revizyondaki görseller       | `changes.images` farkı ve önerilen görsellerin imzalı listesi; #79 dev'e girince ayrı commit. Şimdilik revizyonda yayındaki görseller gösterilir. |
| `platforms` / `partners` RLS | Program Ekibi okumasının dev'de teyidi.                                                                                                           |
| Ekip                         | Profil görünürlük izni kararı (AGENTS.md · Açık konular).                                                                                         |
| Video                        | `ProductDetail` videoyu bağlantı olarak gösterir; sayfa içinde oynatma (embed) ortak bileşende yok.                                               |
| Onay/ret yetki farkı         | `requireProgramTeam` okuma, DB yazma iznine bakıyor; `lib/auth`'a yazma kontrolü (Tech Lead).                                                     |
| Onay anahtarı                | Her ortamda Vault `marketplace_approval_proof_key` + `MARKETPLACE_APPROVAL_PROOF_KEY`; yoksa onay "kullanılamıyor" der.                           |

## Onay ve geri çevirme (T-020, T-021)

Kod `decision/` alt klasöründe; önizlemedeki düğmeler `preview/components/ReviewActions.tsx` ve
`DecisionPanel.tsx` ile bağlanır. Sözleşme: divizyon-veri #129 (onay, ortak dev'de
`20261211050200`) ve #130 (ret).

- **Hangi action:** `ReviewActions` (sunucu bileşeni) action'ları kimlik ve beklenen sürümle
  `.bind` eder. İlk başvuru → `publish_product` / `reject_product` (`products.id`, ürünün
  `updated_at` metni). Bekleyen revizyon → `approve_product_revision` / `reject_product_revision`
  (`product_revisions.id`, revizyonun `updated_at` metni). Sürüm metni DB'den geldiği gibi gider,
  `Date`'e çevrilmez. Başvuru incelemede değilse düğmeler pasif.
- **Partner:** yayına çıkacak değerde `partner_id` varsa (`has_partner`, revizyonda düzenlenmiş
  değer) "Partner bu ürünün yayımlanmasını onayladı" kutusu işaretlenmeden onay düğmesi pasif.
  DB de `p_partner_approved` olmadan 22023 döner; mesaj kutunun altında gösterilir.
- **Geri çevirme:** gerekçe (kırpılmış, en az 20 karakter, sayaçlı) ve isteğe bağlı işaretli alanlar
  (`REVISION_FIELDS`, ekrandaki sırayla). Gerekçe düz metindir.
- **Sonuçlar:** mesajlar `decision/types.ts` · `DECISION_MESSAGES`; ham hata gösterilmez.

  | Sonuç                           | Ekranda                                                                         |
  | ------------------------------- | ------------------------------------------------------------------------------- |
  | yeni sürüm                      | action revalidate eder, istemci kuyruğa döner (`router.push("/review")`)        |
  | `null`                          | "Başvuru artık incelemeye açık değil" + `router.refresh()`; düğmeler kilitlenir |
  | 22023                           | onayda partner kutusunda; retde gerekçe/alan hatası                             |
  | 23514                           | "Ürün yayın koşullarını karşılamıyor ya da bağlantı doğrulaması geçersiz…"      |
  | 42501 + hint `own_team_product` | "Kendi ekibinizin ürünü için karar veremezsiniz"; sayfa yenilenir               |
  | 42501 (hint'siz)                | "Oturumunuz sona ermiş…"                                                        |

- **Kendi ekibinin ürünü (T-002 · PO 10 Ara):** Program Ekibi, karar anında ekibinde olduğu ürün
  için onay, ret, yayından kaldırma, arşivleme ve arşivden alma yapamaz. Kural DB'dedir
  (divizyon-veri #196, yedi fonksiyon: 42501 + `hint = own_team_product`). Uygulamada:
  - action'lar RPC'den önce `isProductMember` ile ön kontrol yapar; RPC hatasında hint, hint'siz
    42501 eşlemesinden önce kontrol edilir (`decision/rpc.ts`, `actions.ts`);
  - önizlemede onay/ret, listelerde "Yayından Kaldır", "Arşivle" ve "Yayına Al" `disabled` yerine
    `aria-disabled` taşır; `title` ve `aria-describedby` görünür açıklamaya bağlanır, tıklama hiçbir
    şey yapmaz (`components/own_team_notice.tsx`);
  - kuyrukta ve kartlarda "Kendi ekibiniz" rozeti gösterilir. Metinler `own_team.ts`'tedir.

- **Yönlendirme istemcide:** Next 16'da `redirect` olay işleyicisinde kullanılamaz; action'da
  `redirect` ise yalnızca başarı yolunda olabilir, hata durumları formda kalmalı. Bu yüzden action
  durum döndürür, kuyruğa dönüş `useRouter` ile yapılır (`functions/redirect`,
  `functions/use-router`).
- **Mükerrer tıklama:** işlem sürerken iki düğme de pasif; DB'de ilk karar geçerli olur.
- **Yetki farkı (açık):** `requireProgramTeam` okuma iznine bakıyor, DB onay/ret için yazma iznine.
  Okuma yetkili ama yazma yetkisiz kullanıcı DB'den `null` alır ve "artık incelemeye açık değil"
  görür. Düzeltme `lib/auth`'ta (Tech Lead).
