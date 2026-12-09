# Katkı rehberi · Marketplace (Squad 03)

Kod kuralları ve mimari: [`AGENTS.md`](AGENTS.md) · Kararlar: [`docs/kararlar.md`](docs/kararlar.md) · Yeni feature: [`docs/yeni-feature-ekleme.md`](docs/yeni-feature-ekleme.md)

## Dal akışı

```text
feature/CU-xxx-ad ──PR (squash)──▶ dev ──yayın PR'ı (merge commit)──▶ main ──▶ Vercel Production (demo)
                                    │
                                    └─ her push'ta CI ("dev'de testler") + Vercel önizlemesi
```

| Dal                         | Ne                                                                                                                             | Kim yazar                                                       |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------- |
| `dev`                       | Varsayılan dal, entegrasyon. CI ve Vercel önizlemesi: `marketplace-git-dev-divizyons-projects.vercel.app` (merge öncesi test). | Yalnızca PR ile; merge Tech Lead (yoksa DevOps)                 |
| `main`                      | Demo. Vercel production dalı.                                                                                                  | Yalnızca `dev` → `main` yayın PR'ı ile; onay ve merge Tech Lead |
| `feature/CU-<id>-<kisa-ad>` | Normal iş. `dev`'den açılır, `dev`'e PR olur.                                                                                  | Developer                                                       |
| `hotfix/CU-<id>-<kisa-ad>`  | Acil düzeltme. Yine `dev`'den açılır ve `dev`'e gider; Tech Lead öne alır, ardından yayın PR'ı. `main`'e doğrudan hotfix yok.  | Developer                                                       |
| `dependabot/**`             | Otomatik bağımlılık güncellemesi, `dev`'e.                                                                                     | Dependabot                                                      |

Bu desenlerin dışındaki dallar oluşturulamaz.

## Adım adım

```bash
git switch dev && git pull
git switch -c feature/CU-z8r3fe7ztc-giris-sayfasi
# ... çalış, commit'le (commit mesajları Türkçe) ...
npm run lint && npm run typecheck && npm test && npm run build
git push -u origin feature/CU-z8r3fe7ztc-giris-sayfasi
gh pr create --base dev --draft --title "CU-z8r3fe7ztc: Giriş sayfası eklendi"
```

1. **Dal adı:** `feature/CU-<clickup-id>-<kisa-ad>`. ClickUp ID küçük harf ve rakamdır (ör. `z8r3fe7ztc`).
2. **PR başlığı:** `CU-<clickup-id>: Türkçe kısa açıklama`. Squash merge'de `dev`'deki commit mesajı bu başlık olur.
3. **PR şablonunu doldur:** Ne değişti · ClickUp linki · Nasıl test ettim · Migration · AI notu · Ekran görüntüsü.
4. **Önizleme:** Vercel yalnızca PR'ı olan dalları build eder. Dalı push edince hemen (taslak) PR aç; sonraki push'ta önizleme linki PR'a yorum olarak gelir. PR'dan önceki ilk push'ta build atlanır, bu normaldir.
5. **Onay ve merge:** Tech Lead onaylar ve squash merge eder (Tech Lead yoksa DevOps). Onaydan sonra yeni commit gelirse onay düşer. Yorumlar çözülmeden merge olmaz. Merge sonrası dal otomatik silinir.

## Zorunlu kontroller

| Kontrol     | Ne bakar                                                                               |
| ----------- | -------------------------------------------------------------------------------------- |
| `kontrol`   | `npm ci` → `npm run lint` → `npm run typecheck` → `npm run build` → `npm test`         |
| `pr-baslik` | `dev`'e: `CU-<id>: açıklama` · `main`'e: `Yayın: YYYY-AA-GG`                           |
| `pr-dal`    | `dev`'e: yalnızca `feature/CU-*`, `hotfix/CU-*`, Dependabot · `main`'e: yalnızca `dev` |

Kurallar tek yerde: `.github/scripts/pr-kurallari.sh`. Yerelde denemek için:

```bash
bash .github/scripts/pr-kurallari-test.sh
```

### CI kırmızıysa

1. PR'daki kırmızı kontrolün **Details** linkinden job logunu aç, ilk hatayı bul.
2. Aynı komutu yerelde çalıştır (ör. `npm run typecheck`), düzelt, **aynı dala** push et. Yeni PR açma.
3. `pr-baslik` kırmızıysa PR başlığını düzenle; kontrol kendiliğinden yeniden çalışır.
4. `pr-dal` kırmızıysa dal adı yanlıştır: doğru adla yeni dal aç (`git switch -c feature/CU-...`), push et, eski PR'ı kapat.
5. Senin değişikliğinle ilgisiz görünen bir hata varsa (ör. `dev`'deki son push CI'ı da kırmızı) Tech Lead'e ve DevOps'a yaz.

## Vercel önizlemesi

Takım kotasını korumak için PR önizlemesi yalnızca elle istenir. Vercel Git entegrasyonu `dev` ve `main` dallarında otomatik çalışır. Kalıcı `dev` önizlemesi ve mevcut Supabase ortamı için D-01 geçerlidir.

- Repo yazma yetkisi olan bir ekip üyesi `gh pr edit <PR_NO> --add-label preview` komutuyla önizleme ister. Bu işlem yapay zekâ araçlarına verilmez.
- İş yalnız aynı repodaki `feature/` veya `hotfix/` dalı ve `kontrol`ü başarılı olan son commit için çalışır. Takımın son 24 saatlik kotası okunamazsa veya `ONIZLEME_TAKIM_SINIRI` eşiğine ulaşılmışsa isteği atlar.
- Güvenilir iş akışı Vercel API’sine yalnızca belirli commit için Preview isteği gönderir. PR kodu Vercel’de derlenir. Vercel erişim anahtarı yalnız GitHub’daki API adımına verilir. Hassas Preview ortam değişkenleri yetkili dallarla sınırlandırılmalıdır.
- Vercel dağıtımın commit’ini ve hazır durumunu doğruladığında PR’a önizleme bağlantısı yazılır. İş bitince etiket kaldırılır. Yeni push için yeniden etiket gerekir.

## Yayın (dev → main)

- Yayın PR'ını DevOps veya QA açar: `gh pr create --base main --head dev --title "Yayın: 2026-12-02" --template yayin.md`.
- Ön koşul: `dev`'deki son push CI'ı yeşil, gereken migration'lar `demo`'da.
- Tech Lead önizlemeyi kontrol eder, onaylar ve **merge commit** ile birleştirir. `main`'e merge Vercel Production build'ini (demo) başlatır.

## Lokal kurulum

```bash
nvm use                      # .nvmrc → Node 26 (engine-strict açık; başka sürümde npm ci durur)
npm ci
cp .env.example .env.local   # ortak dev Supabase URL + publishable key
npm run dev                  # http://localhost:3000
```

Editör: VS Code önerilen eklentileri (ESLint, Prettier, EditorConfig) kurmayı önerir; kaydederken format açıktır. Satır sonları LF'tir (`.gitattributes`). Windows'ta `git config --global core.autocrlf false` önerilir.

## Ortak `dev` veritabanı kuralları

- `dev` Supabase projesi dört squad'ın ortak projesidir. Yalnızca **sentetik veri** kullan; başkalarının kayıtlarını değiştirme veya silme.
- Lokal ve önizleme **hiçbir zaman** `demo` projesine bağlanmaz.
- Şema, migration, RLS ve bucket değişiklikleri bu repoda değil, `divizyon-veri` reposunda PR ile yapılır. PR şablonundaki "Migration gerekiyor mu?" kutusunu işaretle ve linki ekle.
- Secret / service role key hiçbir dosyaya, commit'e veya PR'a yazılmaz. Repo public'tir; push protection secret içeren push'u durdurur.
