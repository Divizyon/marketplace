# T-135 · Geçmiş ürünleri yükleme

2526.divizyon.org'daki takım ürünlerini geçmiş dönem ürünü taslağı olarak ekler. Yayımlamaz.
`veri/` klasörü kişi adı içeren çıktılar içindir ve git'e girmez.

Komutlar repo kökünden çalıştırılır.

1. Onaya sunulacak döküm (giriş ve yazma yok): `node scripts/t135/yukle.mjs --dry-run`
   → `scripts/t135/veri/dry-run.md`. Kişi adı içermez. **Yankı bakmadan 5. adıma geçilmez.**
2. Görselleri hazırlama: `node scripts/t135/yukle.mjs --gorsel` → `scripts/t135/veri/gorsel/`
3. Yazma için Program Ekibi yetkili hesap (şifre ekranda ve komut geçmişinde görünmez):

   ```bash
   read -p "E-posta: " T135_EMAIL && read -s -p "Şifre: " T135_PASSWORD && export T135_EMAIL T135_PASSWORD
   ```

4. Uydurma iki ürünle deneme: `node --env-file=.env.local scripts/t135/yukle.mjs --yaz --ornek`
5. Gerçek yükleme: `node --env-file=.env.local scripts/t135/yukle.mjs --yaz --gercek`

Sonuç ve eksikler `veri/rapor.md`, eklenen ürün ve ekip kimlikleri `veri/kayit.json` içindedir.

## Tekrar çalıştırma ve toplu silme

Kaynak kimliği durak ve sitedeki takım kaydıdır; ürünün sayfa adresine `t135-...` olarak yazılır.
Betik ürünü önce `kayit.json`, sonra bu adresle eşler; aynı adlı başka kayda dokunmaz.

```bash
node --env-file=.env.local scripts/t135/yukle.mjs --sil            # yalnızca listeler
node --env-file=.env.local scripts/t135/yukle.mjs --sil --onayla   # taslakları siler
```

- Deneme ürünleri de aynı işareti taşır; 4. adımdan sonra bu komutla silinir.
- Yayımlanmış ürün silinmez. Ekipler silinmez (silinen ürünler ekibe bağlı kalır).
- Silinen ürünün adresi boşalmaz; yeniden yüklemede sonuna `-2` eklenir.
- `t135-` adresi yayımlamadan önce değiştirilirse o ürün toplu silmeye girmez.

## Görseller

Önce `divizyon-veri` değişikliği (`20261217203000_marketplace_past_period_images.sql`) dev'e uygulanmalı.

1. Drive klasörünü indirip zip'leri tek bir klasöre açın.
2. Eşleştirme (giriş ve yazma yok): `node scripts/t135/gorsel-yukle.mjs --drive <klasör>`
   → `veri/gorsel-rapor.md`. Yanlış eşleşen ya da yayımlanmaması gereken dosya varsa klasörden çıkarın.
3. Yükleme: `node --env-file=.env.local scripts/t135/gorsel-yukle.mjs --drive <klasör> --yaz`
4. Geri alma: `node --env-file=.env.local scripts/t135/gorsel-yukle.mjs --geri-al`

Drive'da eşleşmeyen ürün için `veri/gorsel/<slug>/` (`yukle.mjs --gorsel`) kullanılır.

## Bu betiğin yapmadıkları

- `yukle.mjs` görsel yüklemez; görseller `gorsel-yukle.mjs` iledir.
- Özet, açıklama, kategori, platform ve kaynak yazmaz: sitede yoktur.
- Dönem tanımlamaz. Etkinlik tarihini kapsayan dönem yoksa raporda yazar; dönemi
  `/review/periods` sayfasından tanımlayın. Dönemsiz oluşan taslakların dönemi elle atanır.
