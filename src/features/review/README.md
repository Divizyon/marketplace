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
- **Filtreler:** Durum (`status=pending_review` | `revision`) ve Kaynak (`source=<sources.code>`) değerleri URL arama parametrelerinde tutulur.
- **Önizleme bağlantısı (T-019):** Satır bağlantısı `/review/[id]` (`id = product.id`) olarak önerilir ve kullanılır; ürün başına en fazla bir açık `pending` revizyon olduğu için tek rota hem yeni başvuruyu hem güncelleme başvurusunu açar.

### Dosya haritası

| Dosya                               | İş                                                                                                        |
| ----------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `types.ts`                          | Kuyruk satırı, başvuru türü, filtre ve kaynak seçenek tipleri                                             |
| `schemas.ts`                        | URL `searchParams` çalışma anı doğrulaması (`parseReviewQueueFilter`)                                     |
| `queue.ts`                          | İki kaynağın birleştirilmesi, filtrelenmesi, en eskiden yeniye sıralanması ve `/review/[id]` link üretimi |
| `queries.ts`                        | Sunucu tarafı okuma (`listReviewQueue`, `select('*')` kullanılmaz)                                        |
| `components/ReviewQueueSection.tsx` | Yetki kontrolü (`requireProgramTeam`) + sorgu + hata / boş durum / tablo                                  |
| `components/ReviewQueueFilters.tsx` | URL tabanlı `GET` filtre formu                                                                            |
| `components/ReviewQueueTable.tsx`   | Kuyruk tablosu                                                                                            |

### Varsayımlar (PO / şema kararı bekleniyor)

- **Başvuran ekip (AC-2.1.1-03 / AC-2.1.1-04):** Ürünlerde ekip alanı henüz yok; PO kararı bekleniyor. Tech Lead önerisiyle sütunda geçici olarak Ürün Sahibi (`product_members.is_owner = true` → `ortak.users`) gösterilir, ekip filtresi pasif bırakılır.
- **Sprint (AC-2.1.1-03 / AC-2.1.1-04):** `products.sprint_id` henüz eklenmedi (ayrı teknik iş). AC'den çıkarılmadı; sütun ve filtre şimdilik gizlidir.
- **`ortak.users` okuma izni:** Program Ekibi rolü `ortak.users` satırlarını okuyamazsa kuyruk kırılmaz, hata loglanır ve başvuran alanında `—` gösterilir.

### Bekleyen bağımlılıklar

- **`requireProgramTeam()` (`lib/auth/permissions.ts` · Tech Lead):** `requireProgramTeam` gövdesi (Tech Lead) yazılana kadar sayfa uçtan uca çalışmaz; testler taklitle geçer.
- **Test hesabı rolü:** Uçtan uca deneme için test hesabına `program_team` rolü atanması gerekir.
- **T-019 rotası:** `/review/[id]` sayfası T-019 ile eklenecek.
- **Sonraki işler:** Durum geçişleri (T-020 / T-021) koşullu güncellemeyle yapılır (`updated_at`) — ADR v8 §4.4.
