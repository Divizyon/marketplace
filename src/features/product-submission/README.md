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

- `lib/auth/permissions.ts`: `canCreateProduct`, `requireProductCreator`, `requireProductMember` gövdeleri
  (Tech Lead). Yazılana kadar `/products`, `/products/new` ve `saveDraft` hata fırlatır.
- `marketplace.create_draft_product`: imza tahminidir (`rpc.ts` başındaki not). `npm run db:types` sonrası
  `rpc.ts`'teki yerel tip ve cast silinir.
- Taslak güncellemesi ile teknoloji etiketleri atomik değildir; `update_draft_product` (ya da etiketleri de
  alan tek fonksiyon) şema ekibinden istendi.
- Slug kuralı (`SLUG_PATTERN`, `SLUG_LIMITS`) belgelerde tanımlı değil; Tech Lead'e sorulacak varsayım.
