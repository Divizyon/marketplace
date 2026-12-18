# Marketplace · Squad 03 · AGENTS.md

Bu dosya, repoda çalışan yapay zekâ kodlama araçları (Claude Code, Cursor, Codex vb.) için ekip kurallarıdır. `CLAUDE.md` bu dosyayı içeri aktarır; kurallar yalnızca burada güncellenir. Bölümler: **Proje**, **Komutlar**, **Kurallar**, **Yasaklar**. Repodaki atıflar bölüm numarasıyla değil alt başlık adıyla yapılır (örnek: `AGENTS.md · Klasör yapısı`).

## Proje

021 x Divizyon programındaki dört uygulamadan biri. Ürün ekipleri ürünlerini kaydedip incelemeye gönderir, Program Ekibi inceleyip yayımlar, ziyaretçiler giriş yapmadan vitrinde ürünleri bulur.
Kararların dayanağı: ortak kararlar için **Teknik Altyapı Kararları (26 Kasım 2026)**, squad kararları için **Marketplace ADR v8**, ürün kapsamı için onaylı **User Story ve Kabul Kriterleri · Revize Hali**. Kabul kriteri kodları (`AC-x.x.x-xx`) bu belgeye aittir. Repodaki karar kaydı: `docs/kararlar.md`. Bu dosya ile bir karar çelişirse kararı uygula ve çelişkiyi kullanıcıya bildir.
Marketplace ADR v8 repoda tutulmaz; ekibin Drive'ında **Marketplace Sprinti / 03-Teknik Materyaller** klasöründedir. ADR'a erişimin yoksa ADR'daki bir karara dayanan konularda varsayım yapma, kullanıcıya sor.

**Bu repo public ve MIT lisanslıdır.** Yazdığın her şey herkese açıktır.

### Tech stack

- **Next.js 16, App Router.** Ayrı bir backend YOKTUR: yetki, ürün işlemleri, bağlantı kontrolü ve bildirimler Next.js sunucu kodundadır, zamanlanmış işler Supabase Edge Function'dadır.
- **TypeScript**, **npm**, **Node 26 LTS** (`.nvmrc`).
- **Supabase**, dört squad'ın ortak tek projesi: Postgres, Auth, Storage. Erişim `@supabase/ssr` ile yapılır, ORM yoktur.
- **Test:** Vitest + React Testing Library (unit), Playwright (e2e, S4'te CI'da çalışmaz).
- **Lint/format:** ESLint (`eslint-config-next`) + Prettier.
- **Görsel işleme:** `sharp`, yalnızca sunucuda (küçültme, EXIF temizliği, kapak kırpma; `docs/kararlar.md` · B-14).
- **Deploy:** Vercel. **CI:** GitHub Actions.
- **Yerel geliştirme Docker'sızdır.** Uygulama `dev` projesine publishable key ile bağlanır.
- **Markdown:** `react-markdown`, güvenli alt kümeyle (`docs/kararlar.md` · B-17). Ortak bileşen `src/shared/product-detail/MarkdownDescription.tsx`; vitrinde sunucuda, ürün formu önizlemesinde istemcide çizilir.
- **Henüz seçilmedi:** UI bileşen kütüphanesi ve stil yaklaşımı, çalışma anı doğrulama kütüphanesi.

### Açık konular

Bu konularda varsayım yapma, sor.

- UI bileşen kütüphanesi ve çalışma anı doğrulama kütüphanesi
- Platform ve kaynak listelerinin değerleri; partner ve teknoloji sözlüklerinin yönetim sorumluları
- Sahipsiz görsel dosyalarının Storage'dan temizliği

### Alan sözlüğü

Kodda yalnızca İngilizce karşılık kullanılır. Tüm adlar İngilizce snake_case'tir, ortak alanlar ve durum kodları dahil (Ortak Şema ve Yetki belgesi · K-09, 4 Ara Tech Lead görüşmesi).

| Türkçe | Kodda | Anlamı |
|---|---|---|
| Ürün | `product` | Ürün ekibinin kaydettiği kayıt |
| Ürün ekibi | `product_members` | Ürüne eklenen katılımcılar (`user_id`, proje rolü, Ürün Sahibi işareti) |
| Ürün Sahibi | `is_owner` | Ürünü oluşturan ya da sahipliği devralan üye |
| Ekip (squad) | `marketplace.teams` · `products.team_id` | Ürün oluşturulurken bir kez atanır; oluşturanın tek aktif squad'ı varsa otomatik, yoksa boş kalır ve Program Ekibi doldurur. Ürün ekibi (`product_members`) ayrı kavramdır; Program İzleme görünümünde ekip yoktur (Veri #208) |
| Program Ekibi | `program_team` | Ürünleri inceleyip yayımlayan sistem rolü |
| Seçki | `selection` | Bir etkinlik için seçilen ürünlerin sunum listesi (T-068, T-076) |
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

## Komutlar

`package.json` script'leriyle birebir aynıdır; README'deki tabloyla eşit tutulur.

| Komut                  | Ne yapar                                                     |
| ---------------------- | ------------------------------------------------------------ |
| `npm ci`               | Paketleri `package-lock.json`'dan kurar                      |
| `npm run dev`          | Geliştirme sunucusu (`next dev`, http://localhost:3000)      |
| `npm run build`        | Üretim build'i (Supabase yer tutucu değerleriyle de çalışır) |
| `npm start`            | Build'i çalıştırır (`next start`)                            |
| `npm run lint`         | ESLint (`eslint . --max-warnings 0`): uyarı da CI'ı kırar    |
| `npm run format`       | Prettier ile biçimlendirir (`prettier --write .`)            |
| `npm run format:check` | Biçimi denetler, değiştirmez (`prettier --check .`)          |
| `npm run typecheck`    | Route tiplerini üretir + `tsc --noEmit`                      |
| `npm test`             | Vitest + React Testing Library (`vitest run`)                |
| `npm run test:watch`   | Vitest izleme modu                                           |
| `npm run e2e`          | Playwright duman testleri (yerelde; S4'te CI'da yok)         |
| `npm run db:types`     | `dev` veritabanından tipleri üretir (Supabase CLI girişi). Yalnızca şemayı değiştiren PR'da çalıştır; her PR'da çalıştırma (dev'in disk IO bütçesini tüketir) |

CI her PR'da `npm ci`, lint, typecheck, build ve test çalıştırır. Bir görevi bitti saymadan önce bunlar yerelde geçmelidir.

## Kurallar

### Görev kapsamı

Her oturum TEK bir göreve (ClickUp task) aittir. Kullanıcının verdiği görev dışında hiçbir iş yapma.

**Şema ön kontrolü:** Her görevin planından önce [Marketplace ve ortak Supabase A3 şeması](docs/veritabani/marketplace-ortak-supabase-semasi-a3-2026-12-09.pdf) belgesini incele. Tablo, görünüm, RPC, RLS veya sözlük kullanan işlerde [teknik envanter v2.1](docs/veritabani/marketplace-db-teknik-envanter-v2-1.pdf) içindeki ilgili nesneleri ve açık kararları da oku.

A3 şema 9 Aralık 2026 ortak dev kataloğunu, teknik envanter 6 Aralık 2026 tasarım ve denetim kesitini gösterir. Hedef tasarımı dev'de uygulanmış nesnelerden ayır; kullanacağın ad, imza ve izinleri `divizyon-veri` SQL/migration kayıtları, üretilmiş veritabanı tipleri ve hedef ortama uygulanma kanıtıyla doğrula. Planında belge sürümünü, ilgili nesneleri ve eksik DB bağımlılıklarını belirt. Doğrulanamayan ad veya imzayı tahmin ederek uygulama yazma; eksik sözleşmeyi Tech Lead'e bildir.

Kararlarda önce Marketplace Teknik Dokümantasyon artifact'ını, sonra güncel Drive belgelerini esas al. PDF'lerle çelişen veya erişilemeyen bir karar varsa kullanıcıya bildir.

0. Kod yazmadan önce `git fetch origin` ve `git status` çalıştır.
   - Yeni dal: CONTRIBUTING.md · Adım adım'daki gibi `dev`'i çek, dalı ondan aç.
   - Mevcut dal: `origin/dev`'in gerisindeyse (`git log --oneline HEAD..origin/dev`) söyle; rebase/merge için kullanıcıya sor.
   - Commit edilmemiş değişiklik varsa veya pull fast-forward olmuyorsa dur, sor.
1. Kod yazmadan önce kısa bir plan sun: görevi nasıl anladığın, ilgili kabul kriterleri, değiştireceğin **dosya ve klasörlerin listesi** ve nedenleri. Kullanıcı onaylamadan dosya değiştirme.
2. Onaylanan listedeki dosya ve klasörler bu görevin **kapsamıdır**. Yalnızca bunlarda değişiklik yap. Listede olmayan bir dosyayı değiştirmen gerekirse dur, nedenini açıkla ve onay iste. Kapsamı yalnızca kullanıcı genişletir.
3. Görevle ilgisiz bir bug, refactor, isimlendirme, format veya iyileştirme fırsatı görürsen oturum sonunda "Kapsam dışı gözlemler" başlığı altında listele (düzeltme: bkz. Yasaklar).
4. Paket eklemek, kaldırmak veya güncellemek gerekiyorsa gerekçesiyle sor.
5. Görev belirsizse, kararlarla veya kabul kriterleriyle çelişiyorsa ya da Açık konular'daki bir konuya dokunuyorsa varsayım yapma, sor.
6. Oturum sonunda PR şablonuna uygun bir özet ver:
   - **Ne değişti:** değişen dosyalar ve karşılanan kabul kriterleri
   - **Nasıl test ettim:** çalıştırdığın kontroller ve sonuçları
   - **Migration gerekiyor mu:** evet ise ne gerektiğini yaz (bkz. Ortak veritabanı)
   - **AI notu:** yapay zekâ ile yazılan kısımlar ve geliştiricinin özellikle kontrol etmesi gereken yerler
   - **Kapsam dışı gözlemler**

### İsimlendirme

Tüm adlar **İngilizce snake_case**'tir, ortak alanlar dahil (Ortak Şema ve Yetki belgesi · K-09, 4 Ara Tech Lead görüşmesi): Marketplace'in kendi kodu (dosya, bileşen, fonksiyon, tip), `marketplace` şemasındaki tablo ve kolonlar, ortak alanlar ve durum kodları.
- Ortak alanlar: `user_id` (`ortak.users(id)`'ye referans), `is_deleted`, `updated_at`
- Ürün durum kodları: `draft`, `pending_review`, `published`, `unpublished`, `archived`
- Ortak isimler olduğu gibi kullanılır; onları yeniden adlandırma veya sarmalayıp başka isim verme: `ortak` şeması ve tabloları, şema adları, `pizle_*` görünümleri ve diğer squad'ların yapıları

Zamanlar `timestamptz` olarak UTC saklanır, Europe/Istanbul olarak gösterilir. Arayüz metinleri Türkçedir. Domain terimleri için Alan sözlüğü'ndeki karşılıkları kullan. Sözlükte olmayan bir domain terimi gerekiyorsa kendin isim uydurma, sor.

### Klasör yapısı

Feature bazlı:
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
- **Yetki fonksiyonları (`lib/auth`) Tech Lead tarafından yazılır.** Her zaman `lib/auth`'taki fonksiyonları kullan. İhtiyacın olan kontrol orada yoksa dur ve sor.
- Route handler (`app/**/route.ts`) yalnızca görsel yükleme gibi server action'ın yetmediği durumlarda yazılır; ince kalır, işi feature'a devreder (`docs/kararlar.md` · B-14).
- Ürün detay bileşeni (`shared/product-detail`) vitrin ve inceleme önizlemesi tarafından ortak kullanılır. Henüz yoksa kendi kopyanı yazma, sor.

### Mimari ve güvenlik

- Yetki kontrolleri ve tüm veri işlemleri **sunucu katmanında** yapılır.
- Her korumalı işlemde sunucu önce Supabase Auth oturumunu doğrular, sonra yetkiyi kontrol eder: Program Ekibi rolü `ortak` şemasından (`ortak.user_roles`), ürün ekibi üyeliği ve Ürün Sahibi bilgisi `marketplace` şemasından okunur. RLS veritabanı katmanıdır; sunucu kontrolü yerine geçmez.
- Sorgular **kullanıcının oturumuyla** yapılır, böylece RLS çalışır. Tek istisna: `dev` projesinin URL'i ve publishable key'i `.env.example`'da durur.
- CI build'i Supabase için yer tutucu değerlerle alır. Veri okuyan sayfalar istek anında (dinamik) çalışmalıdır.
- Sunucuya gelen her veriyi çalışma anında doğrula (alan sınırları, sabit listeler, URL biçimi). Ekran kontrolleri atlansa da geçersiz kayıt kaydedilmemeli.
- **Durum geçişleri** yalnızca sunucuda, izin verilen geçiş tablosuna göre yapılır (ADR v8 §4.4). Güncelleme beklenen önceki duruma ve kaydın sürümüne (`updated_at`) **koşullu** yapılır: eşzamanlı iki işlemde ilki geçerli olur, ikinci kullanıcı bilgilendirilir. Mükerrer tıklama mükerrer kayıt oluşturmaz.
- **Markdown açıklama** HTML'e güvenli alt kümeyle çevrilir: ham HTML ve betik çalıştırılmaz. **Gerekçeler** (geri çevirme, yayından kaldırma) düz metin olarak saklanır ve gösterilir.
- **Bağlantı erişilebilirlik kontrolü** sunucudan dış adrese istek attığı için: yalnızca `https`, özel ve iç ağ adresleri (çözümlenen IP dahil) engellenir, yönlendirme sayısı sınırlıdır, zaman aşımı en fazla 10 saniye, yanıt gövdesi okunmaz ya da küçük bir boyutla sınırlanır. Kontrolün ne zaman çalıştığı ve hangi yanıtın başarılı sayıldığı `docs/kararlar.md` · B-15'tedir.
- **Medya:** Supabase Storage, özel bucket, kısa ömürlü imzalı URL. İmzalı URL üretmeden önce önizlemede yetki, vitrinde ürün durumu (Yayında veya Arşivlendi) kontrol edilir. Sunucu dosyayı kabul etmeden önce boyutu ve içeriğin gerçekten görsel olduğunu doğrular. Yükleme route handler'a `XMLHttpRequest` ile, istek başına tek dosya yapılır (ilerleme çubuğu); server action ve imzalı yükleme URL'si kullanılmaz. Küçültme, EXIF temizliği ve kapak kırpma sunucuda `sharp` ile yapılır (`docs/kararlar.md` · B-14).
- **Bildirimler** e-postayla (Resend, `shared/email`) ve durum geçişi veritabanına başarıyla yazıldıktan sonra sunucudan gönderilir. Bildirim hatası geçişi geri almaz, hata kaydedilir. Resend anahtarı ve alıcı adresleri yalnızca sunucu ortam değişkenindedir; adresler istemciye dönmez, loglarda maskelenir (`docs/kararlar.md` §4.8).
- **Giriş:** Supabase Auth. Marketplace'in kendi giriş ekranı vardır.
- **Arama** sunucuda PostgreSQL ile yapılır, Türkçe `İ/i`, `I/ı` eşleşmeleri korunur (`İstanbul / istanbul / ISTANBUL / ıstanbul` ile test et). Arama, filtre ve sıralama sayfa adresinde (URL) tutulur.

### Ürün kuralları (ADR v8 özeti)

Ayrıntılar, alan sınırları ve sabit listeler ADR v8 §4.3–4.5'tedir. Değerleri tahmin etme, oradan al.

- **Roller:** Ürün ekibi ürün bazındadır. Ürünü oluşturan **Ürün Sahibi** olur; bir üründe tam bir Ürün Sahibi vardır. Ürün ekibindeki herkes görüntüler, düzenler, gönderir ve geri çeker. Üye ekleme ve çıkarma, taslak silme ve sahiplik devri yalnızca Ürün Sahibi'ndedir. İnceleme, yayın, geri çevirme, kaldırma ve arşiv **Program Ekibi**'ndedir.
- **Durumlar:** Taslak → İnceleme Bekliyor → Yayında; yan durumlar Yayından Kaldırıldı ve Arşivlendi. **"Geri Çevrildi" bir durum değildir**, Taslak üzerinde gerekçe ve işaretli alanlarla tutulan bir etikettir. Silme fiziksel değildir: `is_deleted`.
- **Olgunluk seviyesi** (Demo, Beta, Yayında, Durduruldu) ürün durumundan ayrı bir kod kümesidir; ikisini karıştırma.
- **Yayındaki ürün:** Olgunluk ve ekip üyeleri incelemesiz, anında yansır. Diğer alanlar ayrı bir **revizyon** olarak saklanır; onaya kadar vitrinde önceki onaylı sürüm görünür.
- **Vitrin:** Liste ve aramada yalnızca Yayında ürünler. Arşivlendi ürün yalnızca doğrudan bağlantıyla, "Arşiv" rozetiyle ve indekslenmeden açılır. Taslak, İnceleme Bekliyor ve Yayından Kaldırıldı ürün 404 verir; silinmiş ürün "Ürün bulunamadı" gösterir. Ziyaretçiye yalnızca ADR v8 §2'deki herkese açık alanlar döner: gerekçeler, Ürün Sahibi bilgisi ve işlem geçmişi asla dönmez.
- **İşlem kaydı:** Durum geçişleri, revizyonlar, incelemesiz güncellemeler, silme, üye değişiklikleri ve sahiplik devri kim ve ne zaman bilgisiyle kaydedilir.

### Ortak veritabanı

Dört squad paylaşır.

- Şemalar: `ortak` · `gunluk` · `degerlendirme` · `marketplace` · `izleme`. Marketplace yalnızca `marketplace` şemasına yazar.
- **Şema değişiklikleri, migration'lar, RLS politikaları, indeksler ve Storage bucket'ları** `divizyon-veri` reposunda PR ile yapılır. Görev şema değişikliği gerektiriyorsa dur, kullanıcıya bildir ve PR özetinde "Migration gerekiyor" olarak belirt.
- Gereken migration `demo`'ya çıkmadan, onu kullanan kod `main`'e (demoya) taşınmaz. Kod, henüz var olmayan bir tabloya veya kolona bağlıysa bunu açıkça yaz.
- Program İzleme Marketplace verisini yalnızca `pizle_marketplace_v1` ve `pizle_marketplace_maturity_history_v1` görünümlerinden, sunucuda `service_role` ile okur; API, `since` uç noktası ve anahtar yoktur. Bu görünümlerin beslendiği alanları değiştiren bir iş görürsen kullanıcıyı uyar.
- `dev` veritabanı ortaktır: yalnızca **sentetik veri** kullan.

### Dizayn

Arayüz, stil, bileşen, renk, tipografi veya boşluk ile ilgili herhangi bir iş yapmadan önce:

1. Repo kökündeki `DESIGN.md` dosyasını oku ve oradaki kurallara uy.
2. `DESIGN.md` yoksa veya işin konusunu kapsamıyorsa kendi dizayn kararını verme. Mevcut bileşenlerin kalıbını aynen kullan ve PR açıklamasına "dizayn kararı gerekti: <konu>" yaz.
3. `DESIGN.md` ile mevcut kod çelişirse `DESIGN.md` geçerlidir. Kodu `DESIGN.md`'ye uydur, ama yalnızca görev kapsamındaki dosyalarda; başka dosyalara dokunma, "Kapsam dışı gözlemler"de listele.

### Git ve PR

- Dal modeli `dev` / `main`'dir (`docs/kararlar.md` · D-01). Dalını `dev`'den aç, PR'ı `dev`'e aç. `dev` varsayılan dal ve entegrasyon dalıdır; her push'ta Vercel önizlemesi alır (sabit adres `marketplace-git-dev-divizyons-projects.vercel.app`). QA bu adreste sentetik veri kullanır. Önizleme ve demo aynı Supabase projesini kullanır; ayrı ortam planlanmıyor. `main` demodur (Vercel production, `marketplace.divizyon.dev`). `main`'e yalnızca `dev` → `main` yayın PR'ı (`Yayın: YYYY-AA-GG`) gider; onu DevOps veya QA açar, Tech Lead merge eder. Ara dal ve `prod` dalı yoktur.
- Acil düzeltme: `hotfix/CU-<clickup-id>-<kisa-ad>`, yine `dev`'den açılır ve `dev`'e gider. `main`'e doğrudan hotfix yok.
- Dal adı: `feature/CU-<clickup-id>-<kisa-ad>`. Bu desenlerin dışında dal açılamaz (CI `pr-dal` denetler).
- PR başlığı: `CU-<clickup-id>: Türkçe kısa açıklama`. CI bu formatı denetler, squash merge'de commit mesajı olur. Commit mesajları Türkçedir; dal içindekiler serbesttir.
- İlgili task'lar tek dal ve tek PR'da olabilir; dal adı ve PR başlığı ana task'ın id'sini taşır, diğerleri PR açıklamasında listelenir (`docs/kararlar.md` · D-03). PR'ı Tech Lead onaylar; merge'ü (squash) yalnızca Tech Lead yapar, Tech Lead yoksa DevOps.
- Push'u geliştirici yapar.

### Next.js 16

Bu sürümde API'ler, kurallar ve dosya yapısı eğitim verindekinden farklı olabilir. Kod yazmadan önce `node_modules/next/dist/docs/` altındaki ilgili rehberi oku ve kullanımdan kaldırma uyarılarına uy. Next.js'in bu dosyaya kendiliğinden eklediği İngilizce blok `next.config.ts`'te `agentRules: false` ile kapalıdır; içeriği bu bölümdedir.

## Yasaklar

Aşağıdakileri yapma. Görev bunlardan birini gerektiriyorsa dur ve kullanıcıya sor.

**Kapsam ve dosyalar**
- Görevle ilgisiz bug, refactor, isimlendirme, format veya iyileştirmeyi düzeltme; yalnızca "Kapsam dışı gözlemler"de listele.
- Paket ekleme, kaldırma veya güncelleme yapma. Seçilmemiş kütüphanelerin (Tech stack · Henüz seçilmedi) yerine geçecek bir paket ekleme.
- Şunlara onaysız dokunma: `AGENTS.md`, `CLAUDE.md`, `.claude/**`, `.github/**`, `package.json`, `package-lock.json`, `.env*` dosyaları.

**Teknoloji**
- Pages Router kullanma. Ayrı API servisi veya backend oluşturma.
- yarn veya pnpm kullanma.
- Supabase CLI komutlarını çalıştırma; tek istisna `npm run db:types`. Yerelde Supabase çalıştırma. Migration'ı kendin uygulama: Tech Lead `divizyon-veri` reposundaki `scripts/ci/dev-yayin.sh` ile uygular.
- Supabase Studio'da tablo ya da SQL editörünü işin bitince kapat. Claude/MCP oturumlarında şema listelemeyi (`list_tables` vb.) tekrar tekrar çağırma. Bunlar dev'in disk IO bütçesini tüketir.

**Güvenlik ve veri**
- Kendi oturum, rol, ürün ekibi veya Ürün Sahibi kontrolünü yazma; `lib/auth`'u kullan.
- İstemci bileşenlerinden Supabase'e doğrudan yazma.
- Secret (service role) key kullanma. Kodda, testte veya örnek dosyada anahtar veya webhook adresi yazma.
- Build sırasında veri çeken sayfa yazma.
- Ayrı giriş servisi veya SSO yazma.
- `ortak` şemasına yazma (salt okunurdur); diğer squad şemalarına dokunma.
- Bu repoda `supabase/` klasörü, migration, RLS politikası, indeks veya Storage bucket tanımı oluşturma.
- `dev` veritabanında başka geliştiricilerin kayıtlarını değiştirme veya silme.

**Git**
- `push` yapma.
- `dev` ve `main` dallarında commit atma. `main`'e PR açma.
