# Marketplace · Squad 03 · AGENTS.md

Bu dosya, repoda çalışan yapay zekâ kodlama araçları (Claude Code, Cursor, Codex vb.) için ekip kurallarıdır. `CLAUDE.md` bu dosyayı içeri aktarır; kurallar yalnızca burada güncellenir.

021 x Divizyon programındaki dört uygulamadan biri. Ürün ekipleri ürünlerini kaydedip incelemeye gönderir, Program Ekibi inceleyip yayımlar, ziyaretçiler giriş yapmadan vitrinde ürünleri bulur.
Kararların dayanağı: ortak kararlar için **Teknik Altyapı Kararları (26 Kasım 2026)**, squad kararları için **Marketplace ADR v8**, ürün kapsamı için onaylı **User Story ve Kabul Kriterleri · Revize Hali**. Kabul kriteri kodları (`AC-x.x.x-xx`) bu belgeye aittir. Repodaki karar kaydı: `docs/kararlar.md`. Bu dosya ile bir karar çelişirse kararı uygula ve çelişkiyi kullanıcıya bildir.
Marketplace ADR v8 repoda tutulmaz; ekibin Drive'ında **Marketplace Sprinti / 03-Teknik Materyaller** klasöründedir. ADR'a erişimin yoksa ADR'daki bir karara dayanan konularda varsayım yapma, kullanıcıya sor.

**Bu repo public ve MIT lisanslıdır.** Yazdığın her şey herkese açıktır.

## 1. Görev kapsamı (KESİN KURAL)

Her oturum TEK bir göreve (ClickUp task) aittir. Kullanıcının verdiği görev dışında hiçbir iş yapma.

1. Kod yazmadan önce kısa bir plan sun: görevi nasıl anladığın, ilgili kabul kriterleri, değiştireceğin **dosya ve klasörlerin listesi** ve nedenleri. Kullanıcı onaylamadan dosya değiştirme.
2. Onaylanan listedeki dosya ve klasörler bu görevin **kapsamıdır**. Yalnızca bunlarda değişiklik yap. Listede olmayan bir dosyayı değiştirmen gerekirse dur, nedenini açıkla ve onay iste. Kapsamı yalnızca kullanıcı genişletir.
3. Görevle ilgisiz bir bug, refactor, isimlendirme, format veya iyileştirme fırsatı görürsen DÜZELTME. Oturum sonunda "Kapsam dışı gözlemler" başlığı altında listele.
4. Paket ekleme, kaldırma veya güncelleme yapma. Gerekiyorsa gerekçesiyle sor.
5. Görev belirsizse, kararlarla veya kabul kriterleriyle çelişiyorsa ya da §9'daki açık bir konuya dokunuyorsa varsayım yapma, sor.
6. Şunlara onaysız dokunma: `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `.github/**`, `package.json`, `package-lock.json`, `.env*` dosyaları.
7. Oturum sonunda PR şablonuna uygun bir özet ver:
   - **Ne değişti:** değişen dosyalar ve karşılanan kabul kriterleri
   - **Nasıl test ettim:** çalıştırdığın kontroller ve sonuçları
   - **Migration gerekiyor mu:** evet ise ne gerektiğini yaz (bkz. §7)
   - **AI notu:** yapay zekâ ile yazılan kısımlar ve geliştiricinin özellikle kontrol etmesi gereken yerler
   - **Kapsam dışı gözlemler**

## 2. Tech stack

- **Next.js 16, App Router.** Pages Router kullanılmaz. Ayrı bir backend YOKTUR: yetki, ürün işlemleri, bağlantı kontrolü ve bildirimler Next.js sunucu kodundadır, zamanlanmış işler Supabase Edge Function'dadır. API servisi oluşturma.
- **TypeScript**, **npm** (yarn veya pnpm kullanma), **Node 26 LTS** (`.nvmrc`).
- **Supabase**, dört squad'ın ortak `dev` ve `demo` projeleri: Postgres, Auth, Storage. Erişim `@supabase/ssr` ile yapılır, ORM yoktur.
- **Test:** Vitest + React Testing Library (unit), Playwright (e2e, S4'te CI'da çalışmaz).
- **Lint/format:** ESLint (`eslint-config-next`) + Prettier.
- **Deploy:** Vercel. **CI:** GitHub Actions.
- **Yerel geliştirme Docker'sızdır.** Yerelde Supabase çalıştırılmaz. Uygulama `dev` projesine publishable key ile bağlanır. Lokal ve önizleme hiçbir zaman `demo` projesine bağlanmaz.
- **Henüz seçilmedi:** UI bileşen kütüphanesi ve stil yaklaşımı, çalışma anı doğrulama kütüphanesi, Markdown kütüphanesi. Bunların yerine geçecek bir paket ekleme, sor.

## 3. İsimlendirme ve klasör yapısı

**İsimlendirme:** Marketplace'in kendi kodu (dosya, bileşen, fonksiyon, tip) ve `marketplace` şemasındaki tablo ve kolonlar **İngilizcedir**. Ortak isimler olduğu gibi kullanılır; onları çevirme, yeniden adlandırma veya sarmalayıp başka isim verme:
- `users` şeması ve tabloları, şema adları, `pizle_*` görünümleri ve diğer squad'ların yapıları
- Ortak ADR alanları: `katilimci_id`, `ekip_id`, `silindi_mi`, `guncellenme_zamani`
- Vitrin durum kodları (`users` sözlüğü): `taslak`, `inceleme_bekliyor`, `yayinda`, `yayindan_kaldirildi`, `arsivlendi`

Zamanlar `timestamptz` olarak UTC saklanır, Europe/Istanbul olarak gösterilir. Arayüz metinleri Türkçedir. Domain terimleri için §10'daki karşılıkları kullan. Sözlükte olmayan bir domain terimi gerekiyorsa kendin isim uydurma, sor.

**Klasör yapısı** (feature bazlı):
```
src/
├── app/                      # İNCE: yalnızca route, layout, metadata. İş mantığı burada yazılmaz.
│   ├── (public)/             # vitrin, oturumsuz
│   ├── (auth)/login/
│   ├── (team)/products/      # ürün ekibi: Ürünlerim, kayıt, düzenleme
│   └── (program)/review/     # Program Ekibi: inceleme kuyruğu
├── features/
│   ├── auth/                 # giriş formu ve çıkış (docs/kararlar.md · B-09)
│   ├── showcase/             # vitrin: liste, arama, filtre, sıralama
│   ├── product-submission/   # ürün kaydı, Ürünlerim, ürün ekibi, incelemeye gönderim
│   └── review/               # inceleme kuyruğu, yayın, geri çevirme, kaldırma, arşiv
│       ├── components/
│       ├── actions.ts        # server actions
│       ├── queries.ts        # sunucu tarafı okuma
│       └── schemas.ts        # çalışma anı doğrulama
├── shared/                   # KORUMALI: feature'lar arası ortak kod (ör. product-detail)
└── lib/                      # KORUMALI: Supabase client, auth ve yetki fonksiyonları, veritabanı tipleri
```

- Bir feature başka bir feature'ın klasöründen import etmez. Ortak ihtiyaç varsa `shared/`'a taşınması gerekir: bunu kendin yapma, sor.
- `shared/` ve `lib/` ayrı task'larla değişir. Görevin bunlarda değişiklik gerektiriyorsa dur ve sor.
- **Yetki fonksiyonları (`lib/auth`) Tech Lead tarafından yazılır.** Kendi oturum, rol, ürün ekibi veya Ürün Sahibi kontrolünü yazma. Her zaman `lib/auth`'taki fonksiyonları kullan. İhtiyacın olan kontrol orada yoksa dur ve sor.
- Ürün detay bileşeni (`shared/product-detail`) vitrin ve inceleme önizlemesi tarafından ortak kullanılır. Henüz yoksa kendi kopyanı yazma, sor.

## 4. Komutlar

```bash
npm ci                # paketleri kur
npm run dev           # http://localhost:3000
npm run lint          # eslint . (Next.js 16'da `next lint` yok)
npm run typecheck     # tsc --noEmit
npm test              # Vitest
npm run build
npm run db:types      # divizyon-veri'den güncel veritabanı tiplerini çeker
```

CI her PR'da `npm ci`, lint, typecheck, build ve test çalıştırır. Bir görevi bitti saymadan önce bunlar yerelde geçmelidir.
Supabase CLI komutlarını çalıştırma.

## 5. Mimari ve güvenlik kuralları

- Yetki kontrolleri ve tüm veri işlemleri **sunucu katmanında** yapılır. İstemci bileşenleri Supabase'e doğrudan yazmaz.
- Her korumalı işlemde sunucu önce Supabase Auth oturumunu doğrular, sonra yetkiyi kontrol eder: Program Ekibi rolü `users`'tan, ürün ekibi üyeliği ve Ürün Sahibi bilgisi `marketplace` şemasından okunur. RLS veritabanı katmanıdır; sunucu kontrolü yerine geçmez.
- Sorgular **kullanıcının oturumuyla** yapılır, böylece RLS çalışır. Marketplace secret (service role) key kullanmaz. Kodda, testte veya örnek dosyada anahtar veya webhook adresi yazma. Tek istisna: `dev` projesinin URL'i ve publishable key'i `.env.example`'da durur.
- **Build sırasında veri çeken sayfa yazma.** CI build'i Supabase için yer tutucu değerlerle alır. Veri okuyan sayfalar istek anında (dinamik) çalışmalıdır.
- Sunucuya gelen her veriyi çalışma anında doğrula (alan sınırları, sabit listeler, URL biçimi). Ekran kontrolleri atlansa da geçersiz kayıt kaydedilmemeli.
- **Durum geçişleri** yalnızca sunucuda, izin verilen geçiş tablosuna göre yapılır (ADR v8 §4.4). Güncelleme beklenen önceki duruma ve kaydın sürümüne (`guncellenme_zamani`) **koşullu** yapılır: eşzamanlı iki işlemde ilki geçerli olur, ikinci kullanıcı bilgilendirilir. Mükerrer tıklama mükerrer kayıt oluşturmaz.
- **Markdown açıklama** HTML'e güvenli alt kümeyle çevrilir: ham HTML ve betik çalıştırılmaz. **Gerekçeler** (geri çevirme, yayından kaldırma) düz metin olarak saklanır ve gösterilir.
- **Bağlantı erişilebilirlik kontrolü** sunucudan dış adrese istek attığı için: yalnızca `https`, özel ve iç ağ adresleri (çözümlenen IP dahil) engellenir, yönlendirme sayısı sınırlıdır, zaman aşımı en fazla 10 saniye, yanıt gövdesi okunmaz ya da küçük bir boyutla sınırlanır.
- **Medya:** Supabase Storage, özel bucket, kısa ömürlü imzalı URL. İmzalı URL üretmeden önce önizlemede yetki, vitrinde ürün durumu (Yayında veya Arşivlendi) kontrol edilir. Sunucu dosyayı kabul etmeden önce boyutu ve içeriğin gerçekten görsel olduğunu doğrular.
- **Bildirimler** durum geçişi veritabanına başarıyla yazıldıktan sonra sunucudan gönderilir. Bildirim hatası geçişi geri almaz, hata kaydedilir. Slack webhook adresi yalnızca ortam değişkenindedir.
- **Giriş:** Supabase Auth. Marketplace'in kendi giriş ekranı vardır. Ayrı giriş servisi veya SSO yazma.
- **Arama** sunucuda PostgreSQL ile yapılır, Türkçe `İ/i`, `I/ı` eşleşmeleri korunur (`İstanbul / istanbul / ISTANBUL / ıstanbul` ile test et). Arama, filtre ve sıralama sayfa adresinde (URL) tutulur.

## 6. Ürün kuralları (ADR v8 özeti)

Ayrıntılar, alan sınırları ve sabit listeler ADR v8 §4.3–4.5'tedir. Değerleri tahmin etme, oradan al.

- **Roller:** Ürün ekibi ürün bazındadır. Ürünü oluşturan **Ürün Sahibi** olur; bir üründe tam bir Ürün Sahibi vardır. Ürün ekibindeki herkes görüntüler, düzenler, gönderir ve geri çeker. Üye ekleme ve çıkarma, taslak silme ve sahiplik devri yalnızca Ürün Sahibi'ndedir. İnceleme, yayın, geri çevirme, kaldırma ve arşiv **Program Ekibi**'ndedir.
- **Durumlar:** Taslak → İnceleme Bekliyor → Yayında; yan durumlar Yayından Kaldırıldı ve Arşivlendi. **"Geri Çevrildi" bir durum değildir**, Taslak üzerinde gerekçe ve işaretli alanlarla tutulan bir etikettir. Silme fiziksel değildir: `silindi_mi`.
- **Olgunluk seviyesi** (Demo, Beta, Yayında, Durduruldu) ürün durumundan ayrı bir kod kümesidir; ikisini karıştırma.
- **Yayındaki ürün:** Olgunluk ve ekip üyeleri incelemesiz, anında yansır. Diğer alanlar ayrı bir **revizyon** olarak saklanır; onaya kadar vitrinde önceki onaylı sürüm görünür.
- **Vitrin:** Liste ve aramada yalnızca Yayında ürünler. Arşivlendi ürün yalnızca doğrudan bağlantıyla, "Arşiv" rozetiyle ve indekslenmeden açılır. Taslak, İnceleme Bekliyor ve Yayından Kaldırıldı ürün 404 verir; silinmiş ürün "Ürün bulunamadı" gösterir. Ziyaretçiye yalnızca ADR v8 §2'deki herkese açık alanlar döner: gerekçeler, Ürün Sahibi bilgisi ve işlem geçmişi asla dönmez.
- **İşlem kaydı:** Durum geçişleri, revizyonlar, incelemesiz güncellemeler, silme, üye değişiklikleri ve sahiplik devri kim ve ne zaman bilgisiyle kaydedilir.

## 7. Ortak veritabanı (dört squad paylaşıyor)

- Şemalar: `users` · `gunluk` · `deg360` · `marketplace` · `program_izleme`. Marketplace yalnızca `marketplace` şemasına yazar. `users` **salt okunurdur**. Diğer squad şemalarına dokunma.
- **Şema değişiklikleri, migration'lar, RLS politikaları, indeksler ve Storage bucket'ları bu repoda YAZILMAZ.** Hepsi `divizyon-veri` reposunda PR ile yapılır. Bu repoda `supabase/` klasörü veya migration dosyası oluşturma. Görev şema değişikliği gerektiriyorsa dur, kullanıcıya bildir ve PR özetinde "Migration gerekiyor" olarak belirt.
- Gereken migration `demo`'ya çıkmadan, onu kullanan kod `prod`'a (demoya) taşınmaz. Kod, henüz var olmayan bir tabloya veya kolona bağlıysa bunu açıkça yaz.
- Program İzleme Marketplace verisini yalnızca `pizle_*_v1` görünümlerinden okur. Bu görünümlerin beslendiği alanları değiştiren bir iş görürsen kullanıcıyı uyar.
- `dev` veritabanı ortaktır: yalnızca **sentetik veri** kullan, başka geliştiricilerin kayıtlarını değiştirme veya silme.

## 8. Git ve PR

- Dalını `main`'den aç, PR'ı `main`'e aç. Ekip gerektiğinde özellik dalları ile `main` arasında bir ara dal kullanabilir (28 Kasım); ara dal da PR ile `main`'e birleşir. Ara dalın adı, ona açılan PR'ların onayı ve CI kapsamı henüz teyit edilmedi (§9): görevin ara dal gerektiriyorsa varsayım yapma, sor. `main` ana akıştır ve demoya kendiliğinden çıkmaz. Demo, Vercel'in production dalı olan `prod`'dan çıkar; `main` → `prod` geçişini yalnızca Tech Lead PR ile yapar. `prod`'a PR açma veya `prod`'a dokunma.
- Dal adı: `feature/CU-<clickup-id>-<kisa-ad>`.
- PR başlığı: `CU-<clickup-id>: Türkçe kısa açıklama`. CI bu formatı denetler, squash merge'de commit mesajı olur. Commit mesajları Türkçedir; dal içindekiler serbesttir.
- Bir task = bir dal = bir PR. PR'ı Tech Lead onaylar; merge'ü (squash) yalnızca Tech Lead yapar, Tech Lead yoksa DevOps.
- `push` yapma. Push'u geliştirici yapar. `main` dalında commit atma.

## 9. Açık konular (varsayım yapma, sor)

- UI bileşen kütüphanesi, çalışma anı doğrulama ve Markdown kütüphaneleri
- Platform ve kaynak listelerinin değerleri; partner listesi ve teknoloji sözlüğünün nerede tutulduğu
- Profil görünürlük izni ve "Marketplace profili" (tanımlı değil)
- Ürün ekibine ve yeni Ürün Sahibi'ne giden bildirimlerin kanalı; Slack kanalı
- İşlem geçmişinin hangi ekranda ve kime gösterileceği
- Ürünün hangi `ekip_id` ile açılacağı (birden fazla ekipteki katılımcı)
- Ara dalın adlandırması, ona açılan PR'ların onayı, CI kapsamı ve ara dal → `main` squash'ında `CU-xxx` başlık formatı
- `pizle_*_v1` görünümlerinin alanları ve kolon isimlendirmesi (Squad 04 ile)
- Revizyonun veri modeli ve görsellerinin yaşam döngüsü

## 10. Alan sözlüğü

Kodda yalnızca İngilizce karşılık kullanılır.
<!-- TODO(Tech Lead): İngilizce karşılıkları onayla -->

| Türkçe | Kodda | Anlamı |
|---|---|---|
| Ürün | `product` | Ürün ekibinin kaydettiği kayıt |
| Ürün ekibi | `product_members` | Ürüne eklenen katılımcılar (`katilimci_id`, proje rolü, Ürün Sahibi işareti) |
| Ürün Sahibi | `is_owner` | Ürünü oluşturan ya da sahipliği devralan üye |
| Ekip | `ekip_id` | `users` şemasındaki program ekibi; ürünü oluşturan ekip |
| Program Ekibi | `program_team` | Ürünleri inceleyip yayımlayan sistem rolü |
| İnceleme kuyruğu | `review_queue` | İncelemeye gönderilmiş başvurular ve revizyonlar |
| İncelemeye gönderim | `submission` | Ürünün Program Ekibi'ne gönderilmesi |
| Geri çevirme | `rejection` | Taslak üzerinde gerekçe ve işaretli alanlarla tutulan etiket |
| Yayımlama / yayından kaldırma | `publish` / `unpublish` | Ürünün vitrine çıkması / vitrinden kalkması |
| Arşiv | `archive` | Yayındaki ürünün keşiften çıkarılması |
| Revizyon | `revision` | Yayındaki ürünün incelemedeki güncellemesi ("Güncelleme incelemede") |
| Vitrin | `showcase` | Giriş yapmadan ürünlerin görüldüğü sayfalar |
| Olgunluk seviyesi | `maturity` | `demo`, `beta`, `live`, `discontinued` |
| Ürün sayfa adresi | `slug` | Vitrindeki ürün URL'inin benzersiz parçası |
| Bağlantı türleri | `link_type` | `live_demo`, `app_store`, `play_store`, `source_code`, `docs` |
| İşlem kaydı | `activity_log` | Kim, ne zaman, hangi işlem |

- **Program İzleme:** Squad 04'ün uygulaması. Marketplace verisini `pizle_*_v1` görünümlerinden okur.
- **divizyon-veri:** Ortak şema, migration, RLS ve veritabanı tipleri reposu. Ortak katman ekibi yönetir.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
