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

## Ürün ekibi (T-010 · US-1.3.1) · bekleyen bağımlılıklar

Dosyalar: `team-*.ts`, `components/ProductTeam*.tsx`, sayfa `app/(team)/products/[id]/team`.

- `lib/auth/permissions.ts`: `requireProductOwner` gövdesi (Tech Lead; imza sabit:
  `(productId: string) => Promise<void>`). Yazılana kadar üye ekleme ve çıkarma hata fırlatır.
- `divizyon-veri` fonksiyonları (Tech Lead, 5 Ara): `add_product_member`, `remove_product_member`,
  `leave_product`, `update_member_role` ve aktif katılımcı listesi. Parametre ve dönüş tipleri ile liste
  fonksiyonunun adı (`list_active_participants`) TAHMİNDİR (`team-rpc.ts` başındaki not). `npm run db:types`
  sonrası `team-rpc.ts`'teki yerel tip ve cast silinir.
- Fonksiyonların kural ihlallerinde döndüğü hata kodları belli değil; şimdilik yalnızca `23505` (mükerrer
  üye) ve `42501` (yetki) ayrı mesaja çevriliyor (`team-actions.ts · toMessage`).
- Aktif katılımcı listesi: 'program' uygulamasının 'katilimci' rolü (divizyon-veri #9) + `is_active = true`;
  Mentor ve Program Ekibi girmez. Süzme veritabanı fonksiyonundadır.
- Üye adları yalnızca aktif katılımcı listesinden eşlenir; sonradan pasifleşen ya da rolü kalkan üye
  "Ekip üyesi" görünür.
  Üye adlarını da döndüren bir fonksiyon gerekip gerekmediği Tech Lead'e soruldu.
- Düzenleme ekranından (`app/(team)/products/[id]/page.tsx`, T-003) bu sayfaya bağlantı T-003 tarafında
  eklenecek.
