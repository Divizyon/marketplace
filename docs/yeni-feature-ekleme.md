# Yeni feature / ekran nasıl eklenir?

Örnek: **Ürünlerim** listesi (US-1.1.3) → `features/product-submission`.

Başlamadan: AGENTS.md · Görev kapsamı — önce plan ve dosya listesi, onaydan sonra kod.

## 1. Veri var mı?

Gereken tablo/kolon `lib/database.types.ts`'te yoksa **bu repoda yazma**. `divizyon-veri`'de PR gerekir; PR özetine "Migration gerekiyor" yaz. Şema hazırsa: `npm run db:types`.

## 2. Okuma → `queries.ts`

`features/showcase/queries.ts`'i örnek al:

```ts
import "server-only";
const supabase = await createClient();                 // oturumlu → RLS
const { data, error } = await supabase
  .schema("marketplace").from("products")
  .select("id, name, status, guncellenme_zamani")      // * değil
  ...;
if (error) { console.error("[product-submission] ...", error.message); return fail("…"); }
return ok(data);
```

## 3. Yazma → `actions.ts`

```ts
"use server";
const user = await requireProductMember(productId); // lib/auth — kendi kontrolünü yazma
const parsed = parseX(formData); // schemas.ts
if (!parsed.ok) return { fieldErrors: parsed.fieldErrors };
// durum geçişiyse: beklenen önceki durum + guncellenme_zamani koşullu güncelleme (ADR v8 §4.4)
```

Kimlik (`katilimci_id` vb.) formdan değil oturumdan alınır.

## 4. Bileşen → `components/`

- Veri çekmeyen saf bileşen (test edilir) + gerekiyorsa veri çeken sunucu bileşeni
- Vitrin ve önizleme ortak detayı için `@/shared/product-detail` — kopyasını yazma

## 5. Sayfa → `app/`

Sayfa yalnızca yerleştirir. Veri okuyan bileşen `<Suspense>` içinde. Korumalı yeni alan → `lib/auth/protected-routes.ts` (Tech Lead onayı).

## 6. Test

Saf bileşen ve `schemas.ts` için Vitest testi; sentetik veri.

## 7. Kontrol

```bash
npm run lint && npm run typecheck && npm test && npm run build
```

| Lint hatası                                    | Çözüm                                               |
| ---------------------------------------------- | --------------------------------------------------- |
| "Bir feature başka bir feature'ı import etmez" | Ortak parça `shared/`'a taşınmalı — Tech Lead'e sor |
| "shared/lib, feature'ları import etmez"        | Bağımlılığı tersine çevir (parametre geç)           |
