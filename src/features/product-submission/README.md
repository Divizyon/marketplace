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
