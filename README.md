# Divizyon Marketplace · Squad 03

> **Divizyon x Zerotoone Yazılım Geliştirme Programı** kapsamında oluşturulmuştur.

021 x Divizyon ürün vitrini. Ürün ekipleri ürünlerini kaydedip incelemeye gönderir, Program Ekibi inceleyip yayımlar, ziyaretçiler giriş yapmadan vitrinde ürünleri bulur.

**Dayanak:** Teknik Altyapı Kararları (26 Kas 2026) · Marketplace ADR v8 · User Story ve Kabul Kriterleri Revize Hali · Karar kaydı: [`docs/kararlar.md`](docs/kararlar.md) · AI kuralları: [`AGENTS.md`](AGENTS.md)

## Kurulum (Docker yok)

```bash
nvm use                      # .nvmrc → Node 26 LTS (engine-strict açık)
npm ci
cp .env.example .env.local   # ortak dev Supabase URL + publishable key
npm run dev                  # http://localhost:3000
```

Uygulama yalnızca ortak `dev` Supabase projesine bağlanır. Secret key geliştiriciye verilmez. Giriş için seed ile açılmış test hesapları kullanılır.

`NEXT_PUBLIC_PRESENTATION_OFFLINE` (isteğe bağlı): `"off"` sunumun internetsiz yenilenmesi için tutulan sayfa kopyasını kapatır (Service Worker kaldırılır, kopyalar silinir); tanımsızsa açık. Değer build'e gömülür: değiştirmek için Vercel'de ortam değişkenini güncelleyip yeniden deploy etmek gerekir.

## Komutlar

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
| `npm run db:types`     | `dev` veritabanından tipleri üretir (Supabase CLI girişi)    |

CI her PR'da `npm ci`, lint, typecheck, build ve test çalıştırır. Bir görevi bitti saymadan önce bunlar yerelde geçmelidir.

## Klasör yapısı

```
src/
├── app/                        İNCE: yalnızca route, layout, metadata
│   ├── (public)/               vitrin (/, /showcase/[slug]) — oturumsuz
│   ├── (auth)/login/
│   ├── (team)/products/        ürün ekibi — korumalı
│   └── (program)/review/       Program Ekibi — korumalı
├── features/
│   ├── showcase/               ← REFERANS FEATURE: yenisini yazarken buna bakın
│   ├── product-submission/     Epic 1 (boş, README'de kapsam)
│   ├── review/                 Epic 2 (boş, README'de kapsam)
│   └── auth/                   giriş formu ve çıkış
├── shared/                     KORUMALI: feature'lar arası ortak kod
│   ├── product-detail/         vitrin + inceleme önizlemesi ortak bileşeni
│   ├── ui/                     geçici form/hata bileşenleri
│   ├── product-status.ts       durum ve olgunluk kodları
│   ├── result.ts               Result / FormState kalıbı
│   └── format.ts               tarih (Europe/Istanbul)
├── lib/                        KORUMALI: Supabase, auth, veritabanı tipleri
│   ├── supabase/               server.ts (oturumlu istemci), proxy.ts
│   ├── auth/                   session.ts, permissions.ts (TODO Tech Lead), protected-routes.ts
│   ├── database.types.ts       divizyon-veri'den gelir (şu an yer tutucu)
│   └── env.ts
└── proxy.ts                    oturum yenileme + korumalı yol yönlendirmesi
```

**Bağımlılık yönü:** `app → features → shared → lib`. Feature'lar birbirini import etmez. ESLint ile zorunlu.

**Bu repoda olmayanlar:** `supabase/` klasörü, migration, RLS, bucket — hepsi `divizyon-veri` reposunda.

## Bir feature'ın anatomisi

```
features/<ad>/
├── components/     UI — saf bileşenler + veri çeken sunucu bileşenleri
├── queries.ts      OKUMA: oturumlu istemci → seçili kolonlar → Result döndür
├── actions.ts      YAZMA: lib/auth → doğrula → işlem → redirect / FormState
├── schemas.ts      çalışma anı doğrulama
└── types.ts
```

Adım adım: [`docs/yeni-feature-ekleme.md`](docs/yeni-feature-ekleme.md)

## Çalışma akışı

Kalıcı iki dal var: **`dev`** (varsayılan dal, entegrasyon) ve **`main`** (demo, Vercel production). Ayrıntılar ve kurallar: [`CONTRIBUTING.md`](CONTRIBUTING.md)

1. ClickUp task `CU-xxx` → dal `feature/CU-xxx-kisa-ad` (`dev`'den)
2. PR `dev`'e · başlık `CU-xxx: Türkçe kısa açıklama` · PR şablonunu doldur
3. CI (`kontrol`, `pr-baslik`, `pr-dal`) yeşil + Tech Lead onayı → squash merge (Tech Lead, yoksa DevOps)
4. `dev` demoya kendiliğinden çıkmaz; `dev` → `main` yayın PR'ı (`Yayın: YYYY-AA-GG`) Tech Lead onayı ve merge'üyle demoya çıkar

## Lisans

MIT · Repo public: yalnızca sentetik veri, kişisel bilgi veya anahtar yok.
