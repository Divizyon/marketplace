# Marketplace · Sistem Mimarisi

> Kaynak: "Marketplace Teknik Dokümantasyon" sitesi → Mimari → Sistem Mimarisi (sayfa güncellemesi 1 Aralık 2026, şema tarihi 28 Kasım 2026).
> Dayanak: Marketplace ADR v8 (Teknik Altyapı Kararları), §2–4.6. Squad 03 · S4 demo.

## Özet

- Marketplace **tek bir Next.js 16 (App Router) uygulamasıdır**. React arayüzü ve Node.js sunucu katmanı aynı repoda, TypeScript ile geliştirilir. **Ayrı API servisi yoktur.**
- Uygulama ortak Vercel takımındaki Marketplace projesinde çalışır.
- Veri, kimlik ve medya için dört squad'ın paylaştığı **ortak Supabase** (`dev` ve `demo` projeleri) kullanılır.
- Veri erişimi `supabase-js` (`@supabase/ssr`) ile, **kullanıcının oturumuyla** yapılır; ORM yoktur. RLS bu yüzden doğrudan çalışır.
- Yetki iki katmanlıdır: sunucuda **RBAC**, veritabanında **RLS**.
- Program İzleme (Squad 04) Marketplace tablolarına doğrudan erişmez; yalnızca `pizle_*_v1` görünümünden salt okunur okur.

## İstek akışı şeması

Gösterim: `-->` ana istek akışı, `-.->` yan akış / dönüş, kesik kutular (`:::tbd`) henüz seçilmemiş veya değerlendirmedeki bileşenler. Kenar etiketlerindeki numaralar iletişim yollarıdır (bkz. Katman 3).

```mermaid
flowchart TD
    subgraph K1["1 · İstemci"]
        START(["BAŞLANGIÇ<br/>Ürün ekibi · Program Ekibi · Ziyaretçi"])
        BROWSER["Tarayıcı · React arayüzü<br/>Next.js 16 · App Router · TypeScript<br/>kayıt · Ürünlerim · inceleme kuyruğu · vitrin<br/>https://*.vercel.app"]
        UI["UI ve stil<br/>değerlendirmede"]:::tbd
        START --> BROWSER
        UI -.- BROWSER
    end

    subgraph K2["2 · Edge"]
        CDN["Vercel CDN<br/>sayfalar ve statik dosyalar"]
    end

    subgraph K4["4 · Uygulama"]
        SERVER["Next.js sunucu kodu<br/>Node 26 LTS · Vercel Functions<br/>[gözlem: log · DevOps]"]
        DEC{"Oturum gerekli mi?<br/>korumalı işlem mi?"}
        PUBLIC["Herkese açık<br/>vitrin · oturumsuz<br/>yalnızca yayındakiler"]
        AUTHZ["Oturum + yetki kontrolü<br/>rol · ekip üyeliği · ürün sorumluluğu<br/>[kontrol: RBAC]"]
        VALID["Veri doğrulama + durum geçişi<br/>Taslak → İnceleme → Yayında"]
        EDGEFN["Supabase Edge Functions<br/>zamanlanmış işler"]
    end

    subgraph K5["5 · Veri"]
        subgraph PG["Supabase PostgreSQL · ortak dev + demo · arama: PostgreSQL sorguları · [kontrol: RLS]"]
            S_MP["marketplace şeması · yazılır"]
            S_ORTAK["ortak şeması · salt okunur"]
            S_VIEW["pizle_marketplace_v1 ·<br/>pizle_marketplace_maturity_history_v1"]
        end
        AUTH["Supabase Auth<br/>ortak hesap · SSO yok"]
        SMTP["SMTP<br/>Resend / Brevo · seçilmedi"]:::tbd
        STORAGE["Supabase Storage<br/>özel bucket · JPEG/PNG/WebP<br/>en fazla 5 MiB"]
        PIZLE["Program İzleme<br/>Squad 04 · salt okunur"]:::tbd
    end

    BROWSER -->|"1 · HTTPS [kontrol: TLS]"| CDN
    CDN -->|"sayfa / sunucu isteği"| SERVER
    SERVER --> DEC
    DEC -->|"Hayır"| PUBLIC
    DEC -->|"Evet"| AUTHZ
    AUTHZ --> VALID
    VALID -->|"2 · supabase-js · kullanıcının oturumuyla"| PG
    PUBLIC -->|"yayındaki ürünler"| S_MP
    EDGEFN -.->|"işler"| PG
    AUTHZ -.->|"3 · oturum doğrulama"| AUTH
    AUTH -.->|"5 · e-posta"| SMTP
    STORAGE -.->|"4 · görseller tarayıcıya [kontrol: imzalı URL]"| BROWSER
    S_VIEW -.->|"6 · salt okunur"| PIZLE

    classDef tbd stroke-dasharray: 5 4
```

### Altyapı ve ortamlar (Katman 6)

```mermaid
flowchart LR
    subgraph PLATFORM["Platform"]
        VERCEL["Vercel<br/>tek takım · 4 proje"]
        NODE["Node 26 + npm<br/>Docker yok"]
    end
    subgraph ENV["Ortamlar"]
        LOCAL["Lokal<br/>geliştirici"]
        PREVIEW["PR önizleme<br/>Vercel Preview"]
        DEMO["main dalı → Demo<br/>Vercel Production · dev'den yayın PR'ı"]
        SB_DEV[("Supabase dev<br/>publishable key")]
        SB_DEMO[("Supabase demo<br/>yalnızca program ekibi")]
    end
    PREVIEW -.-> SB_DEV
    LOCAL -.-> SB_DEV
    DEMO -.-> SB_DEMO
```

> Not: Orijinal şemada ok yalnızca _PR önizleme → Supabase dev_ için çizili. _Lokal → Supabase dev_ bağlantısı şemadan değil, aynı dokümandaki metinden alındı ("lokal: dev Supabase projesi · publishable key, Docker yok").

**Kural: Önizleme ve lokal ortam asla `demo`'ya bağlanmaz.**

Geliştirme süreci (GitHub, Actions, `divizyon-veri` migration CI, Dependabot, secret scanning, korumalı `main`) bu şemada yer almaz; CI/CD Pipeline ve Deploy sayfalarındadır.

## Bileşen şeması (yapısal görünüm)

```text
Kullanıcılar
 ├─ Ürün ekibi      → ürün kaydı ve gönderim
 ├─ Program Ekibi   → inceleme ve yayın
 └─ Ziyaretçi       → herkese açık vitrin, oturumsuz
        │ tarayıcı
        ▼
Ortak Vercel hesabı · Marketplace projesi · tek Next.js uygulaması
 ├─ React arayüzü           (TypeScript · tarayıcıda)
 └─ Node.js sunucu katmanı  (TypeScript · yetki ve veri işlemleri)
        │ ürün işlemleri ve arama · kimlik ve rol okuma · görseller · oturum doğrulama
        ▼
Ortak Supabase · dev ve demo projeleri
 ├─ Supabase Auth     → ortak hesap · Marketplace'in kendi giriş ekranı
 ├─ Supabase Storage  → görseller · özel bucket, imzalı URL
 ├─ Edge Functions    → zamanlanmış işler
 └─ Tek Supabase veritabanı · RLS
     ├─ marketplace şeması   → ürün kayıtları
     ├─ ortak şeması         → kimlik, üyelik, roller
     └─ Yayın görünümü       → pizle_*_v1 · alanlar belirlenecek   [belirlenmedi]
        ▲ salt okunur erişim
        │
Program İzleme (Squad 04) → yayın verisini görünümden okur          [belirlenmedi]
```

Veritabanında `ortak`, `gunluk`, `degerlendirme`, `marketplace`, `izleme` şemaları vardır; Marketplace yalnızca `marketplace` (yazar) ve `ortak` (salt okur) şemalarını kullanır.

## Katmanlar ve Marketplace karşılıkları

| Katman                 | Görevi                                         | Marketplace'teki karşılığı                                                                                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| 1 · İstemci            | Kullanıcının gördüğü ve etkileştiği arayüz     | Tarayıcı; Next.js 16 (App Router) sayfaları, React, TypeScript. Ekranlar: kayıt formu, Ürünlerim, inceleme kuyruğu, önizleme, vitrin. UI ve stil değerlendirmede.                                                                                            |
| 2 · Edge               | İsteği karşılayan, kullanıcıya en yakın katman | Vercel CDN (sayfalar ve statik dosyalar), HTTPS/TLS, `*.vercel.app` alan adı, PR önizleme linkleri.                                                                                                                                                          |
| 3 · İletişim           | Bileşenlerin birbiriyle konuşma yolları        | Tarayıcı → Next.js: HTTPS. Sunucu → Supabase: supabase-js (`@supabase/ssr`). Tarayıcı → Storage: imzalı URL. Auth → e-posta: özel SMTP (Resend ya da Brevo, seçilmedi). Marketplace → Program İzleme: `pizle_marketplace_v1` ve `pizle_marketplace_maturity_history_v1` görünümleri (sunucuda `service_role`); API ya da webhook yok. |
| 4 · Uygulama           | İş kurallarının çalıştığı yer                  | Next.js sunucu kodu (Node 26 LTS, Vercel Functions): oturum doğrulama, RBAC, veri doğrulama, durum geçişleri. Zamanlanmış işler için Supabase Edge Functions.                                                                                                |
| 5 · Veri               | Verinin ve dosyaların saklandığı yer           | Supabase PostgreSQL: `marketplace` şeması, salt okunur `ortak` şeması, RLS, arama. Storage: özel bucket, JPEG/PNG/WebP, en fazla 5 MiB. Supabase Auth: ortak hesap.                                                                                          |
| 6 · Altyapı            | Her şeyi çalıştıran platform ve araçlar        | Vercel (tek takım, 4 proje), Supabase `dev` ve `demo`, GitHub (5 repo) ve GitHub Actions, `divizyon-veri` migration CI, Node 26 ve npm. Docker yok.                                                                                                          |
| 7 · Gözlem ve Güvenlik | Tüm katmanları izleyen ve koruyan kurallar     | Vercel logları (DevOps inceler), secret key yalnızca Vercel ve GitHub Secrets'ta, secret scanning ve push protection, Dependabot, RBAC + RLS, korumalı `main`.                                                                                               |

### İletişim yolları (şemadaki numaralar)

| #   | Yol                                    | Yöntem                                     |
| --- | -------------------------------------- | ------------------------------------------ |
| 1   | Tarayıcı → Vercel CDN / Next.js        | HTTPS (TLS)                                |
| 2   | Next.js sunucu → Supabase PostgreSQL   | supabase-js, kullanıcının oturumuyla       |
| 3   | Next.js sunucu → Supabase Auth         | oturum doğrulama                           |
| 4   | Supabase Storage → Tarayıcı            | görseller, imzalı URL                      |
| 5   | Supabase Auth → SMTP                   | e-posta (sağlayıcı seçilmedi)              |
| 6   | `pizle_marketplace_v1`, `pizle_marketplace_maturity_history_v1` → Program İzleme | salt okunur görünümler, yalnız `service_role` |

### Kontrol / gözlem noktaları

| Nokta        | Tür     | Konum                                |
| ------------ | ------- | ------------------------------------ |
| TLS          | kontrol | Tarayıcı → Edge                      |
| log · DevOps | gözlem  | Next.js sunucu kodu (Vercel logları) |
| RBAC         | kontrol | Oturum + yetki kontrolü adımı        |
| RLS          | kontrol | Supabase PostgreSQL                  |
| imzalı URL   | kontrol | Storage → Tarayıcı                   |

## OSI katmanları (ağ iletişimi için)

OSI ayrı bir modeldir; Marketplace kodu OSI'nin 7. katmanındadır.

![OSI katmanlarına göre mimari](osi.svg)

| Katman        | Marketplace'te karşılığı                                                                                         | Kim yönetir                   |
| ------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| 7 · Uygulama  | React arayüzü, Next.js sunucu kodu, HTTPS istekleri, Supabase Data API, Auth, Storage, Edge Functions, SMTP, DNS | Biz ve platformlar            |
| 6 · Sunum     | TLS şifreleme, JSON, UTF-8 (Türkçe karakterler), JPEG/PNG/WebP görsel biçimleri, sıkıştırma                      | Tarayıcı, Vercel, Supabase    |
| 5 · Oturum    | TLS el sıkışması, bağlantı yeniden kullanımı, Supavisor bağlantı havuzu                                          | Platformlar                   |
| 4 · Taşıma    | TCP; HTTPS için 443, Postgres için 5432                                                                          | İşletim sistemi               |
| 3 · Ağ        | IP ve internet yönlendirmesi                                                                                     | İnternet sağlayıcıları, bulut |
| 2 · Veri bağı | Wi-Fi, Ethernet, veri merkezi ağları                                                                             | Ağ donanımı                   |
| 1 · Fiziksel  | Kablo, fiber, radyo                                                                                              | Ağ donanımı                   |

Giriş oturumu (Supabase Auth çerezi) bir uygulama kavramıdır ve OSI 7. katmandadır; 5. katmandaki oturum ağ bağlantısının oturumudur.

## Ürün kaydından vitrine

1. **Ürün sorumlusu** ürünü girer ve incelemeye gönderir. Sunucu Supabase Auth oturumunu doğrular, ardından yetkiyi ve gelen veriyi kontrol eder. Ürün kaydı `marketplace` şemasında, görseller özel Storage bucket'ında tutulur; video ilk aşamada link olarak eklenir.
2. **Program Ekibi** ürünü inceleme kuyruğundan açar. Önizleme, vitrindeki ürün detay bileşenini kullanır. Yayımlama işlemini yetki kontrolünden sonra sunucu uygular.
3. **Ziyaretçi** giriş yapmadan vitrini açar. Sunucu yayındaki ürünlerin yalnızca herkese açık alanlarını döndürür. Bir revizyon incelemedeyken vitrinde önceki onaylı sürüm görünür.
4. **Program İzleme** yayın bilgisini yalnızca `pizle_*_v1` görünümlerinden okur.

Ürün durum geçişi: `Taslak → İnceleme → Yayında`.

## Neden bu yapı?

- Bir özelliği üstlenen ekip üyesi ekranı ve sunucu işlemini birlikte teslim eder; ayrı API uygulamasının kurulum ve entegrasyon işi yoktur.
- Ortak TypeScript tipleri ürün durumu ve veri alanı uyuşmazlıklarını geliştirme sırasında yakalar; sunucu gelen veriyi çalışma anında da doğrular.
- İnceleme önizlemesi ve vitrin aynı ürün detay bileşenini kullanır.

## Sık sorulanlar

- **Bir üye başka ekibin ürününü düzenleyebilir mi?** Hayır. Sunucu rolü, ekip üyeliğini ve ürün sorumluluğunu kontrol eder; RLS veritabanı düzeyinde satır erişimini sınırlar.
- **Ayrı bir REST API servisi var mı?** Hayır. Ürün işlemleri Next.js sunucu kodunda, zamanlanmış işler Supabase Edge Function'da yürütülür.
- **Marketplace nereden yayına alınır?** Squad 03 reposu ortak Vercel takımındaki Marketplace projesine bağlıdır. Her PR'a önizleme linki açılır. PR'lar entegrasyon dalı `dev`'e birleşir; demoya Vercel production dalı `main`'den, `dev` → `main` yayın PR'ıyla çıkılır.

## Açık / belirlenmemiş noktalar

| Konu                                       | Durum                                                                      |
| ------------------------------------------ | -------------------------------------------------------------------------- |
| UI bileşen kütüphanesi ve stil yaklaşımı   | Değerlendiriliyor                                                          |
| SMTP sağlayıcısı (Resend / Brevo)          | Seçilmedi                                                                  |
| Klasör yapısı (App Router düzeni)          | Dokümanda henüz yazılmadı                                                  |
