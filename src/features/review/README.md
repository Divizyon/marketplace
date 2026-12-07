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
- **Önizleme bağlantısı (T-019):** Satır bağlantısı `/review/[id]` (`id = product.id`) olarak önerilir ve kullanılır; ürün başına en fazla bir açık `pending` revizyon olduğu için tek rota hem yeni başvuruyu hem güncelleme başvurusunu açar.

### Dosya haritası

| Dosya                               | İş                                                                                                                                 |
| ----------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `queue-types.ts`                    | Kuyruk satırı, başvuru türü, filtre ve kaynak seçenek tipleri                                                                      |
| `schemas.ts`                        | URL `searchParams` çalışma anı doğrulaması (`parseReviewQueueFilter`)                                                              |
| `queue.ts`                          | İki kaynağın birleştirilmesi, filtrelenmesi, en eskiden yeniye sıralanması, Ürün Sahibi seçenekleri ve `/review/[id]` link üretimi |
| `queue-queries.ts`                  | Sunucu tarafı okuma (`listReviewQueue`, `select('*')` kullanılmaz)                                                                 |
| `components/ReviewQueueSection.tsx` | Yetki kontrolü (`requireProgramTeam`) + sorgu + hata / boş durum / tablo                                                           |
| `components/ReviewQueueFilters.tsx` | URL tabanlı `GET` filtre formu                                                                                                     |
| `components/ReviewQueueTable.tsx`   | Kuyruk tablosu                                                                                                                     |

### Notlar

- **Sprint (AC-2.1.1-03 / AC-2.1.1-04):** Sprint alanı şemaya eklenene kadar gizli (PO kararı 7 Ara; T-013, T-018, T-019 için aynı). AC'den çıkarılmadı.
- **`ortak.users` okuma izni:** Program Ekibi rolü `ortak.users` satırlarını okuyamazsa kuyruk kırılmaz, hata loglanır; Ürün Sahibi sütununda `—`, filtre seçeneğinde "Adı görüntülenemiyor" gösterilir ve filtre sahip kimliğiyle çalışmaya devam eder.

### Bekleyen bağımlılıklar

- **`requireProgramTeam()` (`lib/auth/permissions.ts` · Tech Lead):** `requireProgramTeam` gövdesi (Tech Lead) yazılana kadar sayfa uçtan uca çalışmaz; testler taklitle geçer.
- **Test hesabı rolü:** Uçtan uca deneme için test hesabına `program_team` rolü atanması gerekir.
- **T-019 rotası:** `/review/[id]` sayfası T-019 ile eklenecek.
- **Sonraki işler:** Durum geçişleri (T-020 / T-021) koşullu güncellemeyle yapılır (`updated_at`) — ADR v8 §4.4.
