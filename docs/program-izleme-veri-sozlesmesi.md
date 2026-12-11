# Program İzleme veri sözleşmesi v1

> Kaynak: PO (Emine), 10 Aralık 2026. E5 · US-5.1.1 … US-5.2.2. Bu belge sözleşmenin repodaki kopyasıdır; AC-5.1.1-01 için paylaşılması yeterlidir.
> Uygulama: `src/features/program-api/`, rotalar `src/app/api/v1/`. Eşleme ve açık sorular PR CU-z8r3feb5ef'tedir.
> Not: ADR v8 §4.6 (`docs/kararlar.md`) Program İzleme'nin yalnızca `pizle_*_v1` görünümünü okumasını öngörür; bu sözleşme salt okunur JSON API ister. Tech Lead teyidi bekleniyor.

## Erişim ve güvenlik (AC-5.1.4)

- Temel adres: `https://<marketplace-alanı>/api/v1`
- Kimlik doğrulama: `Authorization: Bearer <anahtar>`. Anahtar kodda tutulmaz. Program Ekibi anahtarı yenileyip iptal edebilir.
- Yetki: yalnızca GET, yazma yok.
- İstek sınırı: dakikada 60. Aşılırsa `429`.
- Biçim: JSON, UTF-8.

## Hata kodları

| Kod | Anlamı                                                             |
| --- | ------------------------------------------------------------------ |
| 200 | Başarılı                                                           |
| 400 | Geçersiz parametre (ör. bozuk `since` tarihi)                      |
| 401 | Anahtar yok, geçersiz ya da iptal edilmiş                          |
| 404 | Ürün bulunamadı ya da hiç yayımlanmamış                            |
| 429 | İstek sınırı aşıldı                                                |
| 500 | Sunucu hatası. Marketplace tarafında kaydedilir ve bildirim üretir |

## İzleme

- 15 dakikada 5'ten fazla hata olursa ya da 24 saat hiç istek gelmezse Marketplace ekibine Slack bildirimi gider.
- Son başarılı aktarım ve son hatalar yönetim ekranında görünür.

## Ürün kaydı: 17 alan

- Değeri olmayan alan yanıttan çıkarılmaz, `null` gönderilir.
- Alan adları İngilizce snake_case.
- category, platforms ve source değerleri Marketplace sözlük tablolarındaki kodlardır (İngilizce snake_case); Türkçe etiketler gönderilmez.
- Tarih-saatler ISO 8601 ve UTC, `Z` ekiyle.

| Alan               | Tip                   | Boş olabilir mi | Açıklama                                                              |
| ------------------ | --------------------- | --------------- | --------------------------------------------------------------------- |
| id                 | string (UUID)         | Hayır           | Ürünün değişmeyen kimliği                                             |
| name               | string                | Hayır           | Ürün adı                                                              |
| summary            | string                | Hayır           | Tek cümlelik özet                                                     |
| category           | string (sözlük)       | Hayır           | `categories` sözlüğünün kodu, ör. `web`, `mobile`                     |
| platforms          | string[] (sözlük)     | Hayır           | `platforms` sözlüğünün kodları, en az bir, ör. `["web","mobile"]`     |
| source             | string (sözlük)       | Hayır           | `sources` sözlüğünün kodu, ör. `sprint_case`, `partner_project`       |
| url                | string (URL)          | Hayır           | Herkese açık ürün sayfası                                             |
| status             | string                | Hayır           | published, archived, unpublished                                      |
| is_active          | boolean               | Hayır           | Kaldırılan üründe false                                               |
| first_published_at | tarih-saat            | Hayır           | İlk yayın, sonradan değişmez (AC-2.3.1-05)                            |
| updated_at         | tarih-saat            | Hayır           | Son onaylı güncelleme                                                 |
| unpublished_at     | tarih-saat            | Evet            | Yayından kaldırılma zamanı                                            |
| is_past_period     | boolean               | Hayır           | Geçmiş dönem ürünü, hedef sayımına girmez (AC-1.1.1-10)               |
| period             | {id, name}            | Evet            | E6 (T-093) bitene kadar her zaman null                                |
| maturity           | {id, name}            | Evet            | Olgunluk seviyesi                                                     |
| team               | {id, name, is_active} | Evet            | Programda olmayan ekipte is_active: false. Üye bilgisi gönderilmez    |
| sprint             | {id, name, period}    | Evet            | Yalnızca Sprint case ürünlerinde dolu. Bir üründe en fazla bir sprint |

## Olgunluk ölçeği

Aynı zamanda `GET /api/v1/maturity-levels` uç noktasından döner.

| id      | name       | Açıklama                                                          |
| ------- | ---------- | ----------------------------------------------------------------- |
| demo    | Demo       | Temel fikir çalışır hâlde, gerçek kullanıma hazır değil           |
| beta    | Beta       | Ana özellikler çalışıyor, gerçek kullanıcılarla test ediliyor     |
| live    | Yayında    | Kararlı ve herkese açık, çalışan demo ya da mağaza bağlantısı var |
| stopped | Durduruldu | Geliştirme ve destek sona erdi                                    |

Kimlikler iki tarafta birebir aynıdır ve ad değişse de değişmez. Aynı ekip ya da sprint asla iki farklı kimlikle gönderilmez.

## Uç noktalar

| Uç nokta                                   | Ne döner         | Notlar                                                 |
| ------------------------------------------ | ---------------- | ------------------------------------------------------ |
| GET /api/v1/products                       | Ürün listesi     | `page`, `page_size` (en fazla 100), `since`            |
| GET /api/v1/products/{id}                  | Tek ürün         | Yoksa ya da hiç yayımlanmadıysa 404                    |
| GET /api/v1/products/{id}/maturity-history | Olgunluk geçmişi | Eskiden yeniye. Değiştiren kişinin kimliği gönderilmez |
| GET /api/v1/maturity-levels                | Olgunluk ölçeği  | Sabit sözlük                                           |

## `since` sorgusu

- `since=2026-12-10T00:00:00Z` verilirse yalnızca o andan sonra değişen ürünler döner. Her ürün bir kez, güncel hâliyle.
- Değişiklik sayılanlar: yeni yayın, onaylanan güncelleme, olgunluk/ekip/sprint/dönem değişikliği, yayından kaldırma, arşivleme, yeniden yayımlama.
- Değişiklik en geç 5 dakikada görünür. Değişiklik kayıtları en az 30 gün saklanır.
- Aynı sorgu tekrar çalıştırılırsa mükerrer kayıt oluşmaz. Program İzleme kaydı `id` ile günceller.

### Liste yanıtı örneği

```json
{
  "data": [
    {
      "id": "7c1e2b40-9a3d-4f1e-8b2c-1d5e6f7a8b90",
      "name": "Stilağı",
      "summary": "Kombin öneren uygulama",
      "category": "mobile",
      "platforms": ["web", "mobile"],
      "source": "sprint_case",
      "url": "https://marketplace.example/urun/stilagi",
      "status": "published",
      "is_active": true,
      "first_published_at": "2026-12-08T09:30:00Z",
      "updated_at": "2026-12-10T14:02:11Z",
      "unpublished_at": null,
      "is_past_period": false,
      "period": null,
      "maturity": { "id": "beta", "name": "Beta" },
      "team": { "id": "tm_014", "name": "Kuzey", "is_active": true },
      "sprint": { "id": "sp_2026_07", "name": "Sprint 7", "period": null }
    }
  ],
  "page": 1,
  "page_size": 100,
  "total": 1,
  "next_page": null
}
```

### Olgunluk geçmişi örneği

```json
{
  "product_id": "7c1e2b40-9a3d-4f1e-8b2c-1d5e6f7a8b90",
  "history": [
    { "from": null, "to": "demo", "changed_at": "2026-12-01T10:00:00Z", "is_estimated": false },
    { "from": "demo", "to": "beta", "changed_at": "2026-12-09T16:20:00Z", "is_estimated": false }
  ]
}
```

`is_estimated: true`, eski ürünler için tahmini olarak girilen ilk kayıtları işaretler (T-059).

## Kurallar

- Yalnızca yayımlanmış sürümler gönderilir. İncelemedeki değişiklikler onaylanana kadar API'ye yansımaz. Yayımlanmış sürüm canlı tablolardır, revizyon kaydı kullanılmaz.
- Gönderilen ürünler: Yayında, Arşivlendi ve daha önce yayımlanıp kaldırılmış (`is_active: false`) ürünler.
- Hiçbir zaman gönderilmeyenler:
  - Taslak ve İnceleme Bekliyor durumundaki ürünler
  - ret ve kaldırma gerekçeleri, inceleme notları, seçki notları
  - kişisel bilgiler: ekip üyelerinin adı, e-postası, hesabı; hesapsız üye adları; destek e-postası
- Değişiklik süreci:
  - Alan eklemek v1 içinde yapılır.
  - Alan silmek ya da adını veya anlamını değiştirmek `/api/v2` gerektirir.
  - `period`'un null'dan dolu bir değere geçmesi değişiklik sayılmaz.

## Sözleşmedeki açık konular

- Program İzleme tarafında muhatap kim?
- Program İzleme'de hazır bir ekip ve sprint kimlik listesi var mı?
- Dönem biçimi ne olacak?
- Program İzleme veriyi ne sıklıkla çekecek?
- Alan adı ne olacak, anahtar Program İzleme'ye nasıl iletilecek?
