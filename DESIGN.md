# Divizyon Marketplace · Tasarım Kuralları

Bu dosya Marketplace arayüzünün **tek görsel kaynağıdır**. Renk, yazı, boşluk, köşe, gölge ve bileşen kararları buradan okunur; koda başka değer yazılmaz.

- **Kaynak:** PO'ların 10 Aralık 2026'da seçtiği iki taslak, "Asıl açık tema" ve "Asıl koyu tema" (tema demosu, ortak taslak panosu).
- **Kimin için:** Geliştiriciler. Bir ekranın **neleri içereceği** (alanlar, akış, metinler) kabul kriterlerinden, **nasıl görüneceği** bu dosyadan gelir.
- **Stil yaklaşımı:** CSS Modules ve global CSS değişkenleri. Ek UI kütüphanesi yok.
- **Durum:** Site bu kurallarla yeniden yapıldı (T-096). Yeni ekranlar bu dosyaya göre geliştirilir.

> Bu dosya `AGENTS.md · Kurallar` ile birlikte geçerlidir. Çelişki görürsen kodu değiştirmeden Tech Lead'e sor.

---

## İçindekiler

1. [Temel ilkeler](#1-temel-ilkeler)
2. [Tema: açık, koyu, sistem](#2-tema-açık-koyu-sistem)
3. [Renk tokenları](#3-renk-tokenları)
4. [Tipografi](#4-tipografi)
5. [Boşluk, ızgara ve kırılma noktası](#5-boşluk-ızgara-ve-kırılma-noktası)
6. [Köşe, kenarlık, gölge, hareket](#6-köşe-kenarlık-gölge-hareket)
7. [globals.css (kopyala)](#7-globalscss-kopyala)
8. [Bileşenler](#8-bileşenler)
9. [Sayfa şablonları](#9-sayfa-şablonları)
10. [Logo](#10-logo)
11. [Erişilebilirlik](#11-erişilebilirlik)
12. [Arayüz metinleri](#12-arayüz-metinleri)
13. [Kod kuralları (CSS Modules)](#13-kod-kuralları-css-modules)
14. [Güncel tutma kuralı ve PR kontrol listesi](#14-güncel-tutma-kuralı-ve-pr-kontrol-listesi)

---

## 1. Temel ilkeler

1. **Ürün önce gelir.** Süsleme, ürün kartlarının ve içeriğin önüne geçmez.
2. **İki tema, tek sistem.** Açık ve koyu temada yalnızca renk değerleri değişir; yazı, boşluk, köşe ve bileşenler aynıdır.
3. **Değer yazma, token kullan.** Koda `#hex`, sabit `px` boşluk ya da sabit köşe yazılmaz; her değer bir CSS değişkeninden gelir.
4. **Masaüstü vitrin, mobil uygulama.** Masaüstünde vitrin düzeni (bento), mobilde uygulama hissi veren 3 sütunlu ızgara kullanılır.
5. **Klavye ve ekran okuyucu her zaman çalışır.** Tıklanan her şey gerçek bir `<button>` ya da `<a>`'dır.

---

## 2. Tema: açık, koyu, sistem

### Davranış

| Durum                       | Sonuç                                                              |
| --------------------------- | ------------------------------------------------------------------ |
| Kullanıcı hiç seçim yapmadı | **Sistem** teması: işletim sisteminin `prefers-color-scheme` ayarı |
| Kullanıcı "Açık" seçti      | Her zaman açık tema                                                |
| Kullanıcı "Koyu" seçti      | Her zaman koyu tema                                                |
| Kullanıcı "Sistem" seçti    | Seçim silinir, sistem ayarına dönülür                              |

- Seçim `localStorage` içinde `marketplace_theme` anahtarıyla saklanır. Değerler: `light`, `dark`; anahtarın olmaması "sistem" demektir.
- Seçim `<html data-theme="light|dark">` ile uygulanır. `data-theme` yoksa sistem ayarı geçerlidir.
- Sayfa ilk açılırken yanlış temanın görünüp değişmesini (flash) önlemek için tema **boyamadan önce** küçük bir satır içi betikle ayarlanır.
- Tema seçici üç seçeneklidir: **Sistem / Açık / Koyu**. Yeri (PO kararı, T-096): oturum açmış kullanıcı için **Profilim** menüsü; ayrıca herkes, giriş yapmamış ziyaretçi dahil, **alt bilgideki** seçiciyi kullanır. Sayfadaki seçiciler aynı seçimi gösterir. Seçici bir radyo grubudur: Tab seçili seçeneğe gelir, ok tuşları ve Home/End seçimi değiştirir.
- Kod: `src/shared/ui/theme.ts` (boyamadan önce çalışan betik ve anahtar), `src/shared/ui/ThemeSwitcher.tsx` (seçici). Aşağıdaki örnekler bu dosyaların özüdür.

### Kod

**1) Boyamadan önce temayı uygula:** `src/app/layout.tsx`

```tsx
import { Manrope } from "next/font/google";
import "./globals.css";

const manrope = Manrope({
  subsets: ["latin", "latin-ext"], // Türkçe karakterler için latin-ext şart
  variable: "--font-sans",
  display: "swap",
});

// Boyamadan önce çalışır; seçim yoksa hiçbir şey yapmaz (sistem teması).
const themeScript = `try{var t=localStorage.getItem("marketplace_theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr" className={manrope.variable} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>{children}</body>
    </html>
  );
}
```

> `suppressHydrationWarning` yalnızca `<html>` üzerindedir; `data-theme` sunucuda yoktur, istemcide eklenir.

**2) Tema seçici:** `ThemeSwitcher` (istemci bileşeni)

```tsx
"use client";
import { useEffect, useState } from "react";
import styles from "./ThemeSwitcher.module.css";

type ThemeChoice = "system" | "light" | "dark";
const STORAGE_KEY = "marketplace_theme";
const OPTIONS: { value: ThemeChoice; label: string }[] = [
  { value: "system", label: "Sistem" },
  { value: "light", label: "Açık" },
  { value: "dark", label: "Koyu" },
];

function applyTheme(choice: ThemeChoice) {
  const root = document.documentElement;
  try {
    if (choice === "system") {
      delete root.dataset.theme;
      localStorage.removeItem(STORAGE_KEY);
    } else {
      root.dataset.theme = choice;
      localStorage.setItem(STORAGE_KEY, choice);
    }
  } catch {
    // localStorage kapalıysa tema yalnızca bu oturumda uygulanır
  }
}

export function ThemeSwitcher() {
  const [choice, setChoice] = useState<ThemeChoice>("system");

  useEffect(() => {
    const t = document.documentElement.dataset.theme;
    setChoice(t === "light" || t === "dark" ? t : "system");
  }, []);

  return (
    <div role="radiogroup" aria-label="Tema" className={styles.segmented}>
      {OPTIONS.map((o) => (
        <button
          key={o.value}
          type="button"
          role="radio"
          aria-checked={choice === o.value}
          className={styles.option}
          onClick={() => {
            setChoice(o.value);
            applyTheme(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
```

Görünümü için [Segment kontrolü](#segment-kontrolü) bileşenini kullan.

---

## 3. Renk tokenları

Renkler **rol** adıyla kullanılır; "amber" ya da "siyah" gibi değer adıyla değil. Her rolün açık ve koyu değeri vardır.

| Token                   | Rol               | Açık                 | Koyu             | Nerede kullanılır                                                     |
| ----------------------- | ----------------- | -------------------- | ---------------- | --------------------------------------------------------------------- |
| `--color-bg`            | Sayfa zemini      | `#F7F8F9`            | `#000000`        | `body`, sayfa arka planı                                              |
| `--color-panel`         | Menü ve paneller  | `#BABFC9`            | `#0C0C0C`        | Üst menü, filtre çubuğu, açılır paneller, alt bilgi                   |
| `--color-card`          | Kartlar           | `#FFFFFF`            | `#151515`        | Ürün kartı, bilgi kutusu, form alanı arka planı                       |
| `--color-fill`          | Soluk dolgu       | `#EEF0F2`            | `#202020`        | Rozet zemini, görsel yer tutucu, seçili segment, uyarı kutusu         |
| `--color-border`        | Çizgi ve kenarlık | `#D5D8DC`            | `#3A3A3A`        | Kart ve alan kenarlığı, ayırıcı çizgiler                              |
| `--color-text`          | Metin             | `#111317`            | `#FFFFFF`        | Başlıklar ve gövde metni                                              |
| `--color-text-muted`    | İkincil metin     | `#4A4E55`            | `#B8B8B8`        | Açıklama, yardım metni, meta bilgi, yer tutucu                        |
| `--color-brand`         | Marka rengi       | `#E1A041`            | `#E1A041`        | Metin bağlantıları, odak halkası, hover'da başlık                     |
| `--color-primary`       | Ana buton         | `#E1A041`            | `#E1A041`        | Ana buton zemini                                                      |
| `--color-primary-hover` | Ana buton (hover) | `#ECB55E`            | `#F3D981`        | Ana buton üzerine gelince                                             |
| `--color-on-primary`    | Ana buton metni   | `#000000`            | `#000000`        | Ana buton yazısı ve ikonu                                             |
| `--color-accent`        | Öne çıkan vurgu   | `#E1A041`            | `#E1A041`        | Carbon çizgisi, öne çıkan rozet, görsel yer tutucu harfi, avatar tonu |
| `--color-danger`        | Hata              | `#B42318`            | `#FF8A80`        | Alan hatası, hata mesajı                                              |
| `--color-success`       | Başarı            | `#1A7F37`            | `#56D364`        | Başarı mesajı ikonu                                                   |
| `--color-logo`          | Logo harfleri     | `#232323` (Birincil) | `#F5F5F5` (Dişi) | Yalnızca `Logo` bileşeni                                              |

### Türetilmiş değerler

| Token                 | Değer                                                            | Not                                                                                                                |
| --------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `--color-tint`        | `color-mix(in srgb, var(--color-accent) 13%, transparent)`       | Carbon hover zemini                                                                                                |
| `--color-tint-solid`  | `color-mix(in srgb, var(--color-accent) 13%, var(--color-card))` | Kart üzerinde Carbon hover zemini                                                                                  |
| `--color-primary-bar` | `var(--color-on-primary)`                                        | Ana buton üzerindeki Carbon çizgisi. Vurgu ile buton zemini aynı renk olduğu için çizgi buton metni renginde olur. |

### Renk kuralları

- **Amber yalnızca vurgudur.** Büyük yüzeyleri amberle boyama; sayfada amber dolgulu öğe olarak yalnızca ana buton ve küçük rozetler olur.
- **Açık temada menü (`--color-panel`) üzerinde amber yazı kullanma.** Kontrast 1.2:1'dir, okunmaz. Menüde yalnızca `--color-text` ve `--color-text-muted` kullanılır.
- **Hata ve başarı renkleri yalnızca durum bildirir.** Süsleme için kullanılmaz; her zaman ikon ya da metinle birlikte kullanılır, yalnızca renkle anlam verilmez.
- **Yeni renk gerekiyorsa** önce bu tabloya token olarak eklenir ([bkz. §14](#14-güncel-tutma-kuralı-ve-pr-kontrol-listesi)).

### Okunabilirlik (kontrast)

WCAG 2.2 AA: normal yazı en az **4.5:1**, büyük yazı (24px+ ya da 19px+ kalın) ve arayüz öğeleri en az **3:1**.

| Çift                          | Açık            | Koyu   |
| ----------------------------- | --------------- | ------ |
| Metin / zemin                 | 17.5 ✓          | 21.0 ✓ |
| İkincil metin / zemin         | 7.9 ✓           | 10.6 ✓ |
| Metin / kart                  | 18.6 ✓          | 18.3 ✓ |
| İkincil metin / kart          | 8.4 ✓           | 9.2 ✓  |
| Metin / menü                  | 10.1 ✓          | 19.6 ✓ |
| İkincil metin / menü          | 4.5 ✓ (sınırda) | 9.9 ✓  |
| Buton metni / ana buton       | 9.3 ✓           | 9.3 ✓  |
| Buton metni / ana buton hover | 11.3 ✓          | 15.1 ✓ |
| Hata / kart                   | 6.6 ✓           | 8.0 ✓  |
| Başarı / kart                 | 5.1 ✓           | 9.5 ✓  |
| Marka rengi (amber) / zemin   | **2.1**         | 9.3 ✓  |
| Vurgu (amber) / kart          | **2.3**         | 8.1 ✓  |

> **Bilinen sınır (PO kararı, 10 Ara 2026):** Açık temada amber, beyaz ve açık gri üzerinde yazı olarak 4.5:1'in altında kalır. Amber her iki temada da olduğu gibi kullanılır. Bu yüzden açık temada amber **yazıyı** yalnızca bağlantı, rozet ve büyük başlık gibi yerlerde ve her zaman ikinci bir ipucuyla (altı çizili bağlantı, rozet kenarlığı) kullan; gövde metninde ya da tek başına anlam taşıyan küçük yazıda kullanma.

---

## 4. Tipografi

- **Yazı tipi:** Manrope. Başlık ve metin aynı ailedendir.
- **Yükleme:** `next/font/google` ile, `latin` ve `latin-ext` alt kümeleri (Türkçe karakterler için `latin-ext` şarttır). Kod: [§2](#kod).
- **Değişken:** `--font-sans`. Bileşenlerde `font-family` yazılmaz; `body`'den miras alınır.

### Ölçek

| Token            | Boyut (masaüstü) | Boyut (mobil ≤680px) | Kalınlık | Satır yüksekliği | Kullanım                          |
| ---------------- | ---------------- | -------------------- | -------- | ---------------- | --------------------------------- |
| `--text-h1`      | 48px             | 32px                 | 800      | 1.1              | Sayfa başlığı (sayfada tek)       |
| `--text-h2`      | 25px             | 25px                 | 800      | 1.1              | Bölüm başlığı ("Öne çıkanlar")    |
| `--text-h3`      | 18px             | 18px                 | 800      | 1.25             | Kart ve kutu başlığı              |
| `--text-lead`    | 17px             | 17px                 | 400      | 1.55             | Başlık altı açıklama              |
| `--text-body`    | 15px             | 15px                 | 400      | 1.55             | Gövde metni, form alanları        |
| `--text-small`   | 13px             | 13px                 | 400–500  | 1.5              | Yardım metni, meta, breadcrumb    |
| `--text-caption` | 12px             | 12px                 | 500–600  | 1.4              | Rozet, sayaç, avatar baş harfleri |

- Butonlar: `--text-body`, kalınlık **600** (ana), **500** (ikincil).
- Başlıklarda `text-wrap: balance` kullanılır.
- Gövde metni satır başına en fazla ~70 karakter (`max-width: 68ch`).
- 12px altına inilmez.
- Büyük-küçük harf: cümle düzeni ("Öne çıkanlar", "Ürün ekle"). Tamamı büyük harf kullanılmaz.

---

## 5. Boşluk, ızgara ve kırılma noktası

### Boşluk ölçeği (4px taban)

| Token        | Değer | Tipik kullanım                                           |
| ------------ | ----- | -------------------------------------------------------- |
| `--space-1`  | 4px   | İkon ile yazı arası, rozetler arası                      |
| `--space-2`  | 8px   | Kart içi küçük aralar, buton grubu, mobil ızgara aralığı |
| `--space-3`  | 12px  | Form alanı içi, filtre çubuğu                            |
| `--space-4`  | 16px  | Kart iç boşluğu, kart ızgarası aralığı                   |
| `--space-6`  | 24px  | Bölüm içi bloklar, bilgi kutusu iç boşluğu               |
| `--space-8`  | 32px  | Bölümler arası, sütunlar arası                           |
| `--space-12` | 48px  | Sayfa başı/sonu büyük boşluklar                          |

Ölçek dışında değer kullanılmaz (13px, 20px gibi).

### Sayfa

| Token        | Değer                                                          |
| ------------ | -------------------------------------------------------------- |
| `--page-max` | 1280px (içerik en fazla bu genişlikte, ortalı)                 |
| `--page-x`   | `clamp(16px, 4vw, 48px)` masaüstü yan boşluk; mobilde **12px** |

### Kırılma noktası

Tek kırılma noktası vardır: **680px**.

```css
@media (max-width: 680px) {
  /* mobil */
}
```

|              | Masaüstü (>680px)                                                            | Mobil (≤680px)                           |
| ------------ | ---------------------------------------------------------------------------- | ---------------------------------------- |
| Üst menü     | Logo, "Marketplace", Keşfet, Kategoriler, arama kutusu, Ürün ekle, Giriş yap | Logo, arama butonu, Ürün ekle, Giriş yap |
| Hero         | Başlık ve açıklama                                                           | **Yok**; sayfa doğrudan ürünlerle açılır |
| Öne çıkanlar | Bento ızgara (aşağıda)                                                       | 3 sütunlu ızgaranın ilk satırları        |
| Ürün listesi | `repeat(auto-fill, minmax(230px, 1fr))`, aralık `--space-4`                  | 3 sütun, aralık `--space-2`              |
| Ürün detayı  | İki sütun: içerik + 300px bilgi kutusu                                       | Tek sütun                                |
| Formlar      | Tek sütun, en fazla 680px; ikili alan satırları                              | Tek sütun                                |

### Vitrin (bento) ızgarası: masaüstü

5 öne çıkan ürün:

```
┌───────────────┬────────┬────────┐
│               │   2    │   3    │
│       1       ├────────┼────────┤
│               │   4    │   5    │
└───────────────┴────────┴────────┘
grid-template-columns: 2fr 1fr 1fr;   1. kart: grid-row: span 2
```

- 1. kart: görsel alanı en az 220px yüksekliğinde ve kartı doldurur; başlık `--text-h2` boyutunda.
- 2–5. kartlar: görsel 90px; özet metni gizli.
- Öne çıkanların altında **kalan ürünler** normal ızgarada devam eder; öne çıkanlar tekrar edilmez.

### Ürün ızgarası: mobil

```
┌───────────┬─────┐
│           │  2  │
│     1     ├─────┤
│           │  3  │
├─────┬─────┼─────┤
│  4  │  5  │  6  │
├─────┼─────┼─────┤
│  7  │  8  │  9  │   … üçer üçer devam
└─────┴─────┴─────┘
grid-template-columns: repeat(3, minmax(0, 1fr));   1. kart: grid-column: span 2; grid-row: span 2
```

- Öne çıkanlar ve kalan ürünler **tek bir ızgara** gibi akar; boş hücre kalmaz.
- Kartlarda yalnızca görsel ve ürün adı vardır; rozet, özet ve meta gizlenir. **İstisna:** ürünün dönemi varsa dönem rozeti görünür kalır (AC-6.3.3-01, PO kararı 13 Ara 2026); tek satırdır, sığmayan ad "…" ile kısalır.
- Küçük kart: görsel 100px, ad 15px/600 (en fazla 2 satır). Büyük kart: görsel kalan alanı doldurur, ad 22px.
- Filtre ya da arama uygulandığında da aynı düzen geçerlidir (ilk sonuç büyük kart).

### Koleksiyon ızgarası

- Masaüstü: vitrinle aynı kart ve sütunlar (`repeat(auto-fill, minmax(230px, 1fr))`), satırlar arası `--space-6`.
- Ürün kartı değişmez. "Arşiv" rozeti (normal) ve "Küratörün notu" (`--text-small`, ikincil; etiketi 600, `--color-text`) kartın altındadır.
- Mobil: tek sütun, tam kart; küratör notu üç sütunlu ızgarada okunmaz (AC-8.2.1-02, PO kararı 16 Ara 2026).
- Aynı mobil düzen öne çıkan koleksiyonun ilk ürünlerinde, "Tümünü gör" listesinde ve ürün sayfasındaki "Bu koleksiyondaki diğer ürünler"de de geçerlidir. Ana sayfadaki "Koleksiyonlar" şeridi yatay kayar (AC-8.2.2-02).

### Koleksiyon kapağı

- 16:9, en az 1280×720; Program Ekibi seçtiği alanı kırpar (ekip kapağıyla aynı kural).
- Koleksiyon kartında ve öne çıkan alanda yer tutucunun (desen ve ilk harf) yerine geçer, kutuyu `object-fit: cover` ile doldurur. Kapak yoksa yer tutucu kalır.
- Koleksiyon sayfasında breadcrumb'ın altında, başlığın üstünde; ekip sayfasının kapağıyla aynı ölçüde (tam genişlik, en fazla 320px yükseklik, `--radius`).
- Paylaşım kartında ilk ürünlerin kapakları yerine tek ve daha büyük çizilir (480×270).
- Kapak süstür: `alt` boştur, başlık hemen yanında yazar.

### Koleksiyon renk teması

- Seçenekler [§2](#2-tema-açık-koyu-sistem)'deki iki temadır: **Açık** (`light`) ve **Koyu** (`dark`). Seçilmezse koleksiyon ziyaretçinin kendi temasıyla görünür.
- Uygulandığı yerler: koleksiyon kartı, öne çıkan koleksiyonun kapak ve metin alanı, koleksiyon sayfasının giriş bölümü (başlık, açıklama, ürün sayısı, hikâye). Sayfanın kalanı ziyaretçinin temasında kalır.
- Yalnızca renk tokenları değişir (`CollectionTheme.module.css`, değerler `globals.css` ile aynı). Giriş bölümü tema seçildiğinde `--color-bg` zeminli, 1px kenarlıklı, `--radius` köşeli bir alan olur.

---

## 6. Köşe, kenarlık, gölge, hareket

### Köşe

| Token                  | Değer  | Kullanım                                                              |
| ---------------------- | ------ | --------------------------------------------------------------------- |
| `--radius`             | 18px   | Kart, buton, form alanı, arama kutusu, bilgi kutusu, segment kontrolü |
| `--radius-sm`          | 11px   | Rozet                                                                 |
| `--radius-mobile-card` | 15px   | Mobil ızgaradaki ürün kartları                                        |
| `--radius-lg`          | 22px   | Açılır panel, popup                                                   |
| `--radius-full`        | 9999px | Avatar, ikon butonu (yuvarlak), sayaç rozeti                          |

Kartın içindeki görsel köşeleri ayrı yuvarlatılmaz; kart `overflow: hidden` ile keser.

### Kenarlık

Tek kalınlık: **1px solid** `--color-border`. Ayırıcı çizgiler de 1px.

### Gölge

| Token              | Değer                                                      | Kullanım                                                                |
| ------------------ | ---------------------------------------------------------- | ----------------------------------------------------------------------- |
| `--shadow-card`    | `0 1px 2px rgb(0 0 0 / .08), 0 10px 28px rgb(0 0 0 / .14)` | Ürün kartı. Kenarlık olarak `1px solid var(--color-fill)` ile birlikte. |
| `--shadow-popover` | `0 14px 36px rgb(0 0 0 / .30)`                             | Katılımcı popup'ı                                                       |
| `--shadow-menu`    | `0 16px 40px rgb(0 0 0 / .28)`                             | Kategori paneli                                                         |

Bunların dışında gölge kullanılmaz.

### Hareket

| Token             | Değer  | Kullanım                    |
| ----------------- | ------ | --------------------------- |
| `--duration-fast` | 160ms  | Carbon çizgisinin belirmesi |
| `--ease`          | `ease` |                             |

- Hareket yalnızca durum değişikliğini gösterir; süs animasyonu yok.
- `prefers-reduced-motion: reduce` açıksa tüm geçişler kapatılır (globals.css'te hazır).

---

## 7. globals.css (kopyala)

`src/app/globals.css` dosyasının tamamı. Mevcut geçici stilin yerine geçer.

```css
/* Divizyon Marketplace · tasarım tokenları
   Kaynak: DESIGN.md. Buraya token dışında kalıcı stil yazılmaz;
   bileşen stilleri kendi .module.css dosyalarındadır. */

/* ---------- Açık tema (varsayılan değerler) ---------- */
:root {
  color-scheme: light;

  --color-bg: #f7f8f9;
  --color-panel: #babfc9;
  --color-card: #ffffff;
  --color-fill: #eef0f2;
  --color-border: #d5d8dc;
  --color-text: #111317;
  --color-text-muted: #4a4e55;
  --color-brand: #e1a041;
  --color-primary: #e1a041;
  --color-primary-hover: #ecb55e;
  --color-on-primary: #000000;
  --color-accent: #e1a041;
  --color-danger: #b42318;
  --color-success: #1a7f37;
  --color-logo: #232323; /* Birincil logo */

  /* türetilmiş */
  --color-tint: color-mix(in srgb, var(--color-accent) 13%, transparent);
  --color-tint-solid: color-mix(in srgb, var(--color-accent) 13%, var(--color-card));
  --color-primary-bar: var(--color-on-primary);

  /* yazı */
  --text-h1: 48px;
  --text-h2: 25px;
  --text-h3: 18px;
  --text-lead: 17px;
  --text-body: 15px;
  --text-small: 13px;
  --text-caption: 12px;

  /* boşluk */
  --space-1: 4px;
  --space-2: 8px;
  --space-3: 12px;
  --space-4: 16px;
  --space-6: 24px;
  --space-8: 32px;
  --space-12: 48px;
  --page-max: 1280px;
  --page-x: clamp(16px, 4vw, 48px);

  /* şekil */
  --radius: 18px;
  --radius-sm: 11px;
  --radius-mobile-card: 15px;
  --radius-lg: 22px;
  --radius-full: 9999px;

  /* gölge */
  --shadow-card: 0 1px 2px rgb(0 0 0 / 0.08), 0 10px 28px rgb(0 0 0 / 0.14);
  --shadow-popover: 0 14px 36px rgb(0 0 0 / 0.3);
  --shadow-menu: 0 16px 40px rgb(0 0 0 / 0.28);

  /* hareket */
  --duration-fast: 160ms;
  --ease: ease;
}

/* ---------- Koyu tema değerleri ---------- */
/* Sistem koyu ve kullanıcı "Açık" seçmemişse */
@media (prefers-color-scheme: dark) {
  :root:not([data-theme="light"]) {
    color-scheme: dark;
    --color-bg: #000000;
    --color-panel: #0c0c0c;
    --color-card: #151515;
    --color-fill: #202020;
    --color-border: #3a3a3a;
    --color-text: #ffffff;
    --color-text-muted: #b8b8b8;
    --color-brand: #e1a041;
    --color-primary: #e1a041;
    --color-primary-hover: #f3d981;
    --color-on-primary: #000000;
    --color-accent: #e1a041;
    --color-danger: #ff8a80;
    --color-success: #56d364;
    --color-logo: #f5f5f5; /* Dişi logo */
  }
}
/* Kullanıcı "Koyu" seçmişse (sistem ne olursa olsun) */
:root[data-theme="dark"] {
  color-scheme: dark;
  --color-bg: #000000;
  --color-panel: #0c0c0c;
  --color-card: #151515;
  --color-fill: #202020;
  --color-border: #3a3a3a;
  --color-text: #ffffff;
  --color-text-muted: #b8b8b8;
  --color-brand: #e1a041;
  --color-primary: #e1a041;
  --color-primary-hover: #f3d981;
  --color-on-primary: #000000;
  --color-accent: #e1a041;
  --color-danger: #ff8a80;
  --color-success: #56d364;
  --color-logo: #f5f5f5; /* Dişi logo */
}

/* ---------- Mobil ---------- */
@media (max-width: 680px) {
  :root {
    --text-h1: 32px;
    --page-x: 12px;
  }
}

/* ---------- Temel ---------- */
*,
*::before,
*::after {
  box-sizing: border-box;
}

html {
  -webkit-text-size-adjust: 100%;
}

body {
  margin: 0;
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-sans), system-ui, sans-serif;
  font-size: var(--text-body);
  line-height: 1.55;
  overflow-x: clip;
}

h1,
h2,
h3 {
  margin: 0;
  font-weight: 800;
  line-height: 1.1;
  text-wrap: balance;
}
h1 {
  font-size: var(--text-h1);
}
h2 {
  font-size: var(--text-h2);
}
h3 {
  font-size: var(--text-h3);
  line-height: 1.25;
}

p {
  margin: 0;
}

a {
  color: var(--color-brand);
  text-underline-offset: 2px;
}

button,
input,
select,
textarea {
  font: inherit;
  color: inherit;
}

:focus-visible {
  outline: 2px solid var(--color-brand);
  outline-offset: 2px;
}

::placeholder {
  color: var(--color-text-muted);
  opacity: 1;
}

input[type="checkbox"],
input[type="radio"] {
  accent-color: var(--color-primary);
  width: 18px;
  height: 18px;
}

.visually_hidden {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    transition-duration: 0.01ms !important;
    animation-duration: 0.01ms !important;
  }
}
```

### Eski değişkenlerden geçiş

T-096'da eski geçici değişkenler ve global sınıflar (`stack`, `muted`, `card`, `badge`, `field`, `alert` …) kaldırıldı. Eski değişkenlerin karşılığı:

| Eski                    | Yeni                 |
| ----------------------- | -------------------- |
| `--background`          | `--color-bg`         |
| `--foreground`          | `--color-text`       |
| `--muted` (metin rengi) | `--color-text-muted` |
| `--border`              | `--color-border`     |
| `--danger`              | `--color-danger`     |

---

## 8. Bileşenler

Her bileşen için: görünüm, ölçüler ve **durumlar** (normal, hover, odak, seçili/aktif, devre dışı, hata). Değerler token adıyla verilmiştir.

### Carbon etkisi (ortak davranış)

Ekibin kendi adlandırması; IBM Carbon ile ilgisi yoktur. Divizyon uygulamasındaki seçili menü öğesinin davranışıdır:

- **Hover:** Arka plan `--color-tint` ile hafifçe renklenir ve solda dikey bir çizgi belirir.
- **Seçili / aktif:** Aynı görünüm kalıcıdır (ör. menüde bulunulan sayfa).
- **Çizgi:** 3px genişlik, yüksekliğin %44'ü (üstten ve alttan %28), `border-radius: var(--radius-full)` (uçları tam yuvarlak; yuvarlak arayüzde düz köşeli çubuk gibi durmaz), renk `--color-accent`. Sol kenara uzaklığı `calc(var(--radius) * 0.5)`.
- **Hareket:** `transform: scaleY(0)` → `scaleY(1)`, `var(--duration-fast) var(--ease)`.
- **Ana buton:** Çizgi rengi `--color-primary-bar`, zemin hover rengi `--color-primary-hover`.
- **Uygulandığı yerler:** Ana ve ikincil butonlar, menü bağlantıları, segment kontrolü, filtre butonu, kategori kartları, katılımcı kartları.

```css
/* carbon.module.css içindeki paylaşılan kural; bileşen bunu composes ile alır */
.carbon {
  position: relative;
}
.carbon::before {
  content: "";
  position: absolute;
  left: calc(var(--radius) * 0.5);
  top: 28%;
  bottom: 28%;
  width: 3px;
  border-radius: var(--radius-full);
  background: var(--color-accent);
  transform: scaleY(0);
  transition: transform var(--duration-fast) var(--ease);
  pointer-events: none;
}
.carbon:hover::before,
.carbon[aria-current="page"]::before,
.carbon[aria-pressed="true"]::before,
.carbon[aria-expanded="true"]::before {
  transform: scaleY(1);
}
```

Çizgi metnin üstüne binmemesi için Carbon uygulanan öğede sol iç boşluk en az **16px**'tir. Uzaklık `radius × 0.5`'tir (9px): daha küçüğünde çizgi yuvarlak köşeye yapışıp kenarda kesilmiş görünür.

Segment kontrolü ve durum filtresi köşeleri `overflow: hidden` ile kesmez (Chrome, animasyonlu Carbon çizgisi olan çocukları kesmeyi bırakıp düz köşeleri dışarı taşırır); ilk ve son seçenek kendi köşesini taşır. Kap içeriği kadar geniştir (`width: fit-content`); Profilim gibi esneyen bir panelde seçeneklerin sağında boş parça kalmaz. Odak halkası komşu seçeneklere taşmasın diye `outline-offset: -3px` ile içeride çizilir.

### Buton

| Tür         | Görünüm                                                       | Ölçü                                              | Hover                                                                  | Kullanım                                                              |
| ----------- | ------------------------------------------------------------- | ------------------------------------------------- | ---------------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Ana**     | Zemin `--color-primary`, metin `--color-on-primary`, 600      | min-height 42px, yatay iç boşluk 18px, `--radius` | Zemin `--color-primary-hover` + Carbon çizgisi (`--color-primary-bar`) | Sayfadaki asıl eylem: "Ürün ekle", "Gönder", "Ürüne git"              |
| **İkincil** | Saydam, `1px solid --color-border`, metin `--color-text`, 500 | Aynı ölçü                                         | Zemin `--color-tint` + Carbon çizgisi                                  | Yan eylemler: "Giriş yap", "Kaydet", "Paylaş", "Taslak olarak kaydet" |
| **Metin**   | Zemin yok, metin `--color-brand`, 600                         | min-height 32px                                   | Altı çizili                                                            | Düşük öncelik: "Vazgeç", "Filtreleri temizle", "Tümünü göster"        |
| **İkon**    | Saydam, `1px solid --color-border`, ikon `--color-text`       | 40×40px, `--radius`                               | Kenarlık `--color-brand`                                               | Mobil arama butonu. `aria-label` zorunlu.                             |

Kurallar:

- Bir görünümde **tek ana buton** olur.
- Buton grubu: aralık `--space-2`, ana buton solda (formlarda) ya da sağda (üst menüde).
- Metin tek satır (`white-space: nowrap`); tam genişlik butonlarda satır kırılabilir.
- Devre dışı: `opacity: .45`, `cursor: default`, hover etkisi yok. Mümkünse devre dışı yerine neden yapılamadığını gösteren bir ipucu kullan.
- Mobil üst menüde butonlar 40px yükseklik, 12px yatay iç boşluk, 14px yazı.

### Bağlantı

- Renk `--color-brand`, metin içinde altı çizili.
- Hover'da kart başlıkları `--color-brand` olur (kart bağlantısı için ayrıca alt çizgi yok).

### Form alanı (metin, seçim, çok satırlı)

Mevcut `TextField` yapısı korunur (etiket, `aria-invalid`, `aria-describedby`).

| Parça         | Değer                                                                                                                                                   |
| ------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Etiket        | `--text-small` ölçüsünde ama 600 kalınlık, `--color-text`; zorunlu alanlarda etiketin sonunda ` *`                                                      |
| Alan          | Zemin `--color-card`, `1px solid --color-border`, `--radius`, iç boşluk 10px 12px, min-height 44px, `--text-body`                                       |
| Yer tutucu    | `--color-text-muted`                                                                                                                                    |
| Yardım metni  | Alanın altında, `--text-small`, `--color-text-muted`                                                                                                    |
| Odak          | `outline: 2px solid --color-brand` (global)                                                                                                             |
| Hata          | Kenarlık `--color-danger` + `box-shadow: 0 0 0 1px var(--color-danger)`; yardım metninin yerine hata metni, rengi `--color-danger`, solunda uyarı ikonu |
| Alanlar arası | `--space-6`                                                                                                                                             |
| İkili satır   | Masaüstünde `grid-template-columns: 1fr 1fr`, mobilde tek sütun                                                                                         |

- Onay kutusu ve radyo: 18px, `accent-color: --color-primary`, etiket sağında, satır en az 32px.
- Gruplar `fieldset` + `legend` ile yazılır.

- **Seçim listesi (açılan):** Tarayıcının mavi varsayılanı yerine panel görünümü: zemin `--color-card`, kenarlık, `--radius-lg`, `--shadow-popover`; seçenek üzerine gelince `--color-tint-solid`, seçili seçenek `--color-fill` + 600. Özelleştirilebilir select (`appearance: base-select`) desteklenmeyen tarayıcıda yerel liste kalır.
- **Sırala (vitrin):** Etiket ve seçici `--text-body`; seçici "Filtreler" düğmesiyle aynı 42px yükseklikte.

### Arama

- **Masaüstü (üst menü):** Kutu `--color-card`, `1px solid --color-border`, `--radius`, min-height 40px, en fazla 420px; solda arama ikonu. Odakta kutunun kenarlığı `--color-brand` + 1px halka (iç alandaki outline kaldırılır).
- **Mobil:** Üst menüde yalnızca **ikon buton**. Basınca menünün altında tam genişlikte arama alanı açılır ve imleç içine gelir; sağında "Aramayı kapat" (×) butonu. Kapatınca (× ya da Esc) arama temizlenir.
- Arama yazdıkça sonuçlar güncellenir; başlık `“kelime” için sonuçlar` olur. Sonuç sayısı, liste fonksiyonu toplam sayı döndürmediği için şimdilik gösterilmez.
- Kod: kutu `src/features/showcase/components/SiteSearch.tsx` (kök layout'ta); gezinme vitrin filtre formunda kalır, ikisi `search-bridge.ts` olaylarıyla konuşur. Vitrin dışındaki sayfalarda Enter vitrine `?q=` ile gider.

### Üst menü

- `position: sticky; top: 0`, zemin `--color-panel`, alt çizgi `1px solid --color-border`, iç boşluk `--space-3` `--page-x`. Yükseklik 64px (40px öğeler + üst/alt `--space-3`); logo bağlantısına ek dikey boşluk verilmez (logonun çevresinde zaten yüksekliğinin yarısından fazla boşluk kalır). 1100px ve üzeri ekranda menü içerik sütununa (`--page-max`) kilitlenmez: yan boşluk `--space-8`, öğeler arası `--space-6`, menü bağlantıları arası `--space-2`; çünkü menüyü aşağıdaki içerikle hizalamak, öğeleri sıkıştırmaya değmez. Logo ve "Marketplace" tek grup olarak yan yana durur. Geniş ekranda üç bölge vardır: sol (logo, menü), orta (arama, en fazla 560px, kalan yerde ortalanır), sağ (Ürün ekle, Giriş yap / Profilim, aralarında `--space-3`).
- Sıra (masaüstü): Logo · "Marketplace" · Keşfet · Kategoriler · arama · Ürün ekle (ana) · Giriş yap (ikincil).
- "Marketplace" yazısı marka dosyasından gelen görseldir (`public/brand/marketplace-light.webp` açık temada koyu harfli, `marketplace-dark.webp` koyu temada açık harfli; her ikisinde logodaki gibi turuncu geçişler vardır). Yükseklik 19px: yazının küçük harfi logonun küçük harfiyle (26px logoda ~10,5px) aynı boyda olur; taban çizgisi logoyla aynı hizadadır. Sürüm CSS ile temaya göre seçilir, ayırıcı çizgi yoktur, görsel süstür (`alt=""`, ad logo bağlantısındadır).
- Menü bağlantıları: `--color-text-muted`; aktif sayfa `--color-text` + Carbon çizgisi (kalıcı, `aria-current="page"`), zemin rengi **yok**: dolgulu zemin yalnızca fare üzerindeyken (`:hover`) görünür; böylece bulunulan sayfa fare üzerindeki öğeyle karışmaz.
- Mobil: Logo · arama ikonu · Ürün ekle · Giriş yap. Menü bağlantıları gizlenir.

### Kategori paneli

- "Kategoriler" bağlantısı bir **açılır panel** açar; ana sayfada ayrı bir kategori bölümü yoktur.
- Panel menünün altında, `--page-x` boşluklarıyla tam genişlik; zemin `--color-panel`, `1px solid --color-border`, `--radius-lg`, `--shadow-menu`, iç boşluk `--space-4`.
- İçerik: başlık + "Tümünü göster" (metin butonu) + kategori kartları ızgarası `repeat(auto-fill, minmax(150px, 1fr))`, aralık `--space-3`.
  - Panel `--color-panel` zemininde olduğu için "Tümünü göster" burada amber değil `--color-text` renginde ve altı çizilidir (Renk kuralları: menüde amber yazı yok).
- Kategori kartı: zemin `--color-card`, kenarlık, `--radius`; adı (600) ve altında ürün sayısı (`--text-caption`, ikincil). Seçili kategori: kenarlık ve iç halka `--color-accent` + Carbon.
  - **Şimdilik ürün sayısı yok** (T-096): sayılar için ayrı bir sorgu gerekir.
- Kategori seçilince panel kapanır ve sayfa ürün listesine kayar. Esc, dışarı tıklama ve butona tekrar basma paneli kapatır. Butonda `aria-expanded`.

### Filtre

- "Öne çıkanlar" başlığının **altında** bir "Filtreler" butonu (ikincil buton görünümü, solunda filtre ikonu). Etkin filtre sayısı sağında sayaç rozetiyle gösterilir (zemin `--color-accent`, metin `--color-bg`, `--text-caption`, `--radius-full`).
- Basınca filtre paneli açılır: zemin `--color-panel`, kenarlık, `--radius-lg`, yan iç boşluk `--space-6`. Her filtre grubu bir satırdır: solda grup adı (`--color-text-muted`, 144px), sağında seçenekler; satırlar arası `1px --color-border` alt çizgi (üst çizgi değil: fieldset başlığı üst çizgiyi keser). Dar ekranda (680px altı) ad seçeneklerin üstüne geçer. Seçenekler onay kutusu listesi değil, hap düğmelerdir (`--radius-full`, `--color-card` zemin, `--text-small`); seçili olan `--color-tint-solid` zemin, `--color-accent` halka, baştaki amber nokta ve 600 ağırlıkla ayrışır (yalnızca renkle değil). Gerçek onay kutusu etiketin üstünde görünmez durur: klavye, ekran okuyucu ve JavaScript'siz gönderim değişmez. Panel gruplar sütunlara bölünüp aşağı uzamaz; teknoloji gibi uzun gruplar satır içinde sarılır. İçinde: Kategori (seçim), Platform (seçim), Kaynak (segment kontrolü: Tümü / Sprint case / Partner), etkin filtre varsa "Filtreleri temizle".
- Filtre ya da arama etkinken öne çıkanlar gizlenir; başlık "Filtrelenmiş ürünler" olur ve sonuç sayısı gösterilir.
- **Şimdilik (T-096):** Öne çıkanlar ve bento ızgarası yok; ölçüt belirlenince ("en yüksek puanlı 5 ürün") eklenecek. Bu süre içinde bölüm başlığı filtre ve arama yokken "Tüm ürünler"dir; "Filtreler" butonu bu başlığın altındadır, sıralama seçimi aynı satırın sağındadır.
- Filtre çubuğu `<details>` ile yazılır: betik kapalıyken de açılır. Mevcut filtrelerin hepsi (Kategori, Olgunluk, Platform, Kaynak, Teknoloji, Sprint) çubukta onay kutusu gruplarıdır; Kaynak'ın segment kontrolüne geçişi ayrı iştir.
- Sonuç yoksa: "Bu filtrelere uyan ürün yok. Filtreleri temizleyip tekrar dene."

### Segment kontrolü

- Kapsayıcı: `1px solid --color-border`, `--radius`, `overflow: hidden`.
- Seçenek: min-height 36px, iç boşluk 0 12px (Carbon için sol 16px), aralarında 1px çizgi.
- Seçili: zemin `--color-fill`, metin `--color-text`, `aria-pressed="true"` ya da `aria-checked="true"`.
- Kullanım: Kaynak filtresi, tema seçici.

### Rozet

| Tür     | Görünüm                                                                                              | Kullanım                               |
| ------- | ---------------------------------------------------------------------------------------------------- | -------------------------------------- |
| Normal  | Zemin `--color-fill`, metin `--color-text-muted`, `--text-caption`, iç boşluk 2px 9px, `--radius-sm` | Kategori, platform, "Partner"          |
| Vurgulu | Zemin yok, `box-shadow: inset 0 0 0 1px var(--color-accent)`, metin `--color-accent`                 | "Sprint case"                          |
| Hata    | Zemin yok, `box-shadow: inset 0 0 0 1px var(--color-danger)`, metin `--color-danger`, kalınlık 600   | "Geri Çevrildi", "Yayından Kaldırıldı" |

Rozetler satır kırmaz (`white-space: nowrap`); grup aralığı 6px.

### Ürün kartı

**Masaüstü**

| Parça     | Değer                                                                                                                                                                                                                                                                                                               |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Kart      | Zemin `--color-card`, `--radius`, `overflow: hidden`, `--shadow-card` + `1px solid --color-fill`                                                                                                                                                                                                                    |
| Görsel    | Yükseklik 140px. Ürün görseli varsa `object-fit: cover`. Yoksa yer tutucu: zemin `--color-fill` + çapraz çizgi deseni, ortada ürün adının ilk harfi (48px, 800, `--color-accent`)                                                                                                                                   |
| İçerik    | İç boşluk `--space-4`, aralık `--space-2`                                                                                                                                                                                                                                                                           |
| Sıra      | Rozetler (kategori, kaynak) → ad (`--text-h3`) → özet (`--text-small`, ikincil, en fazla 2 satır) → alt satır                                                                                                                                                                                                       |
| Alt satır | Üstte `1px solid --color-border`; solda katılımcı avatarları (en fazla 3 + "+n"), sağda platformlar ("Web · iOS · Android"), `--text-caption`, ikincil. Şimdilik yalnızca platform (vitrin listesi üye döndürmez).                                                                                                  |
| Hover     | Ad `--color-brand` olur                                                                                                                                                                                                                                                                                             |
| Tıklama   | Kartın tamamı tıklanır: kartın üstünü kaplayan `<Link>` ve `aria-label="<Ürün adı> ürününü incele"`. İstisnalar: **kategori etiketi** (ör. "mobile", "web") vitrinde ayrı bir bağlantıdır, tıklayınca `/?category=<kod>` ile filtreler (üzerine gelince amber çerçeve); **olgunluk etiketi** (Beta vb.) tıklanamaz. |
| Seçim     | Kart metni seçilemez (`user-select: none`); yalnızca **ad ve özet** seçilebilir (masaüstü; mobilde ad dokunulunca ürünü açar). Ad ve özet kartın bağlantısının üstündedir (`CardText`): düz tıklama ürünü açar (Ctrl/Cmd/Shift ile yeni sekme), sürükleyip metin seçmek açmaz.                                      |

Yer tutucu deseni:

```css
.placeholder {
  background-color: var(--color-fill);
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 11px,
    color-mix(in srgb, var(--color-border) 55%, transparent) 11px 12px
  );
}
```

**Mobil**: [§5 Ürün ızgarası: mobil](#ürün-ızgarası-mobil). Kart köşesi `--radius-mobile-card`, iç boşluk 10px, yalnızca görsel ve ad.

### Avatar ve katılımcı

- **Avatar:** Daire (`--radius-full`), 34px; baş harfler (en fazla 2) `--text-caption` 600, `--color-text`. Zemin: `color-mix(in srgb, var(--color-accent) <oran>, var(--color-card))`. Oran kişiye göre %18–46 arasından sabit seçilir (kişi kimliğinden türetilir, her yerde aynı kalır).
- **Avatar yığını (kartta):** 26px, birbirinin üstüne −7px, her birinin çevresinde 2px `--color-card` halka; 3'ten fazlaysa "+n".
- **Katılımcı kartı (ürün detayında):** Avatar + ad (600) + rol (`--text-caption`, ikincil). Zemin `--color-card`, kenarlık, `calc(var(--radius) + 6px)`, min-height 46px, sol iç boşluk 12px. Hover ve açıkken kenarlık `--color-brand` + Carbon.
- **Şimdilik (T-096):** Katılımcı kartları yalnızca avatar, ad ve rolle gösterilir; tıklamayla açılan popup yok. Kullanıcının kendi GitHub bağlantısını eklemesi için önce user story gerekir.
- **Ekip üyesi önizleme kartı (T-114 · AC-7.1.4, tasarımcı kararı 17 Aralık 2026):** Yalnız profili açık üyede. Avatarda fotoğraf (yoksa baş harfler), ad profile giden bağlantı; kart hover'da ve önizleme açıkken kenarlık `--color-brand` + Carbon, Carbon için sol iç boşluk 16px. Kapalı profilde, hesapsız ya da pasif üyede kart ve bağlantı yok: "Ekip üyesi · rol".
  - Görünüm: aşağıdaki Katılımcı popup'ı ile aynı (`--color-panel`, kenarlık, `--radius-lg`, `--shadow-popover`, iç boşluk `--space-4`, en fazla 330px). İçerik: 48px fotoğraf ya da baş harfler → ad (600) → başlık (headline, `--text-small`, ikincil) → "Profili gör" metin butonu. Kapat (×) yoktur.
  - Açılma: fareyle üzerine gelince 300ms sonra, ayrılınca 150ms sonra kapanır; kartın üzerindeyken açık kalır. Klavye odağında hemen açılır, Esc kapatır (odak ad bağlantısına döner). Dokunmatik cihazda açılmaz; dokunma doğrudan profile gider.
  - Konum: kartın altında; altta yer yoksa üstünde. Ekran kenarına taşmaz (en az 8px).
  - Hareket: yalnızca `--duration-fast` ile solma; `prefers-reduced-motion` açıksa animasyon yok.
  - Kod: `src/shared/participant-profile/MemberPreview.tsx`.
- **Katılımcı popup'ı:** Karta basınca kartın altında açılır; genişlik en fazla 330px, taşarsa sola kayar. Zemin `--color-panel`, kenarlık, `--radius-lg`, `--shadow-popover`, iç boşluk `--space-4`.
  - İçerik sırası: büyük avatar (48px) + ad + rol + kapat (×) → kısa açıklama → "Dahil olduğu ürünler" (rozet görünümünde, tıklanınca o ürüne gider) → GitHub ve diğer profil bağlantıları.
  - `role="dialog"` ve `aria-label` (kişinin adı); butonda `aria-haspopup="dialog"` ve `aria-expanded`. Açılınca odak kapat butonuna gider; Esc ve dışarı tıklama kapatır, odak karta döner.
  - Aynı anda tek popup açık olur.
  - Dış bağlantılar `rel="noopener noreferrer"` ile yeni sekmede açılır; yalnızca `https://` adresleri gösterilir.

### Katılımcı profili

Herkese açık katılımcı profili (`/participants/<id>`) Detay şablonundadır (T-111–T-113). Kurallar tasarımcının 17 Aralık 2026 kararıdır. Kod: `src/features/participant-profile/components/`.

- **Bölüm sırası:** Dönemler → Öne çıkan → Yetkinlikler → Ürünler → Birlikte çalıştıkları. Rozetler süzdükleri listenin hemen üstündedir; rozete basınca sonuç hemen altında görünür. Gizlenen ya da verisi olmayan bölüm başlığıyla birlikte hiç çizilmez, boş başlık kalmaz.
- **Öne çıkan (en fazla 3, AC-7.1.1-04):** [Vitrin (bento) ızgarası](#vitrin-bento-ızgarası-masaüstü) kalıbı; tasarımcı kararı, 17 Aralık 2026. Öne çıkanlar aşağıdaki "Ürünler" listesinde tekrar etmez.
  - 3 ürün: `grid-template-columns: 2fr 1fr`; 1. kart iki satır kaplar (görsel en az 220px ve kartı doldurur, ad `--text-h2`), 2. ve 3. kart sağda üst üste (görsel 90px, özet gizli).
  - 2 ürün: `1fr 1fr`, ikisi de büyük kart. 1 ürün: tek büyük kart, ızgaranın 2fr sütununda; tam genişliğe yayılmaz.
  - 680px altında [Ürün ızgarası: mobil](#ürün-ızgarası-mobil) geçerlidir: 3 sütun, 1. kart 2×2.
  - Kod: `PublicProfile.tsx` (`ProductList` · `featured`), `PublicProfile.module.css` (`.featured`, `data-count`).
- **Yolculuk (T-112 · AC-7.1.2):** tasarımcı kararı, 17 Aralık 2026.
  - Dönemler dikey çizelgede, en yeni üstte; "Dönem belirtilmemiş" en sonda. Dönem işareti 12px `--color-accent` daire, işaretleri solda 1px `--color-border` çizgi bağlar; dönem adı `--text-h3`, tarihler `--text-small` ikincil.
  - Her dönemin ürünleri kendi satırında yan yana: `repeat(auto-fill, minmax(230px, 1fr))`, aralık `--space-4`. Düğüm kartı: zemin `--color-card`, 1px kenarlık, `--radius`, iç boşluk `--space-4`.
  - Rol değişimi normal [rozet](#rozet)tir ("Tasarım → Frontend"): `--color-fill` zemin, `--text-caption`, `--radius-sm`. Amber dolgu kullanılmaz ([Okunabilirlik](#okunabilirlik-kontrast)).
  - 680px altında düğümler tek sütundur. Kart metni (rol rozetleri, tarihler, olgunluk adımları) 3 sütunda okunamaz; 375px ekranda kart başına ~70px metin alanı kalır.
  - Kod: `ContributionTimeline.tsx`, `ContributionTimeline.module.css`.
- **Yetkinlik rozetleri:**
  - Filtre işi gördükleri için **düğmedir**; [Rozet](#rozet) tablosundaki normal rozet tıklanmayan etiketler içindir (olgunluk etiketi gibi). Görünüm [Filtre](#filtre) bölümündeki hap düğmedir: `--radius-full`, `--color-card` zemin, `--text-small`. Seçili hâl: `--color-tint-solid` zemin, `--color-accent` halka, baştaki amber nokta ve 600 ağırlık. Ekran okuyucu için `aria-pressed`.
  - Metin "Frontend ×3": ad öne çıkar, "×3" `--color-text-muted` rengindedir.
  - Rol ve teknoloji iki ayrı gruptur. Filtre paneli satırı gibi solda grup adı (`--color-text-muted`, 144px), sağda haplar; 680px altında grup adı hapların üstüne geçer. Rozeti olmayan grup çizilmez.
  - Tek seçim: seçili rozete yeniden basınca filtre kalkar. Filtre adreste tutulur (`?badge=role:frontend`); rozete basınca sayfa kaymaz.
- **Filtre etkinken:** Başlık "Ürünler" kalır (vitrindeki gibi "Filtrelenmiş ürünler" olmaz). Yanında "Frontend · 3 ürün" (`--text-small`, `--color-text-muted`; sayı değişince `aria-live="polite"` ile duyurulur), ardından "Filtreyi temizle" metin butonu. Üstteki bölümler yerinde kalır. Sonuç yoksa [boş durum](#boş-durum-yükleniyor-hata): "Bu yetkinlikle eşleşen ürün yok." ve yanında "Filtreyi temizle".
- **Birlikte çalıştıkları:** [Katılımcı kartı](#avatar-ve-katılımcı) kalıbı: 34px avatar (fotoğraf yoksa baş harfler), ad (600), altında rol yerine "N ortak ürün" (`--text-caption`, ikincil). Kart kişinin profiline giden bağlantıdır, popup açmaz; üzerine gelince kenarlık `--color-brand` + Carbon. Carbon çizgisi için sol iç boşluk 16px'tir ([Carbon etkisi](#carbon-etkisi-ortak-davranış)). Izgara `repeat(auto-fill, minmax(220px, 1fr))`, aralık `--space-3`: genişliğe göre kendiliğinden 4, 3 ya da 2 sütun; 680px altında tek sütun. Tablet için ayrı kırılma noktası yoktur.

### Bilgi kutusu (ürün detayı yan sütunu)

- Zemin `--color-card`, kenarlık, `--radius`, iç boşluk `--space-6`, aralık `--space-4`.
- Başlık `--text-h3`; altında tanım listesi (`<dl>`): solda etiket (ikincil), sağda değer (500, sağa hizalı).
- Altta tam genişlik ana buton.

### Uyarı ve bildirim kutusu

- Zemin `--color-fill`, kenarlık, `--radius`, iç boşluk `--space-4`; solda 18px ikon, sağda başlık (600) ve açıklama (`--text-small`, ikincil).
- Bilgi: ikon `--color-accent`. Başarı: ikon `--color-success`. Hata: ikon ve başlık `--color-danger`, `role="alert"`.

### Breadcrumb

- `--text-small`, ikincil; ayırıcı "/"; önceki adımlar bağlantı (`--color-brand`), son adım düz metin. `<nav aria-label="Konum">`.

### Profilim menüsü

- Oturum açmış kullanıcının üst menüdeki butonu: **"Profilim"** (ikincil buton, sağında aşağı ok). Oturum yoksa yerinde "Giriş yap" ikincil butonu durur.
- Basınca butonun altında, sağa hizalı panel açılır: zemin `--color-panel`, kenarlık, `--radius-lg`, `--shadow-menu`, iç boşluk `--space-4`, en az 240px.
- İçerik sırası: e-posta (`--text-small`, ikincil) → bağlantılar (Ürünlerim; yetkisi varsa İnceleme paneli; menü bağlantısı görünümü + Carbon) → "Tema" ve tema seçici → "Çıkış yap" (tam genişlik ikincil buton). Bölümler arası 1px çizgi.
- Davranış Kategori paneliyle aynıdır (`useDisclosure`): `aria-expanded`, Esc ve dışarı tıklama kapatır.
- Kod: `src/features/auth/components/ProfileMenu.tsx`.

### Pencere (dialog)

- Onay pencereleri (yayından kaldır, arşivle, geri çevir onayı) yerel `<dialog>` ile yazılır. Tek stil dosyası: `src/shared/ui/dialog.module.css` (`dialog`, `body`); özelliğe özel kopya yazılmaz.
- Zemin `--color-card`, kenarlık, `--radius-lg`, `--shadow-popover`, iç boşluk `--space-6`, en fazla 680px. Arka perde `color-mix(in srgb, var(--color-bg) 70%, transparent)`.
- Pencerede tek ana buton: pencerenin asıl eylemi, silme ve geri çekme gibi tehlikeli eylemler dahil. Pencereyi açan buton sayfada ikincil ya da metin butonu kalır. "Vazgeç" en sonda metin butonu.

### Tablo

- Yönetim listeleri (inceleme kuyruğu) için. Kutu: zemin `--color-card`, kenarlık, `--radius`; dar ekranda tablo kutusunun içinde yatay kayar.
- Hücre iç boşluğu `--space-3`, satırlar arası 1px çizgi; başlık hücresi `--text-small`, 600, ikincil.
- Kod: `src/shared/ui/table.module.css` (`wrap`, `table`).

### Boş durum, yükleniyor, hata

| Durum      | Kural                                                                                                                                                                                                        |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Boş liste  | Ortalanmamış, listenin yerinde tek cümle (`--color-text-muted`) + varsa bir eylem (metin butonu). Örnek: "Bu filtrelere uyan ürün yok. Filtreleri temizleyip tekrar dene."                                   |
| Yükleniyor | Gelecek içeriğin yerine aynı ölçüde iskelet blokları (`--color-fill`, `--radius`). Dönen ikon yerine iskelet tercih edilir. `aria-busy="true"`. Sayfa ve bölüm `Suspense` yedekleri `LoadingBlock` kullanır. |
| Hata       | Uyarı kutusu (hata türü) + "Tekrar dene" ikincil butonu. Teknik hata metni kullanıcıya gösterilmez.                                                                                                          |
| 404        | Sayfa şablonu içinde başlık + tek cümle açıklama + "Keşfet'e dön" ana butonu.                                                                                                                                |

---

## 9. Sayfa şablonları

Hazır olmayan bir ekranı yaparken önce hangi şablona uyduğuna bak.

| Şablon    | Yapı                                                                                                                                                                               | Örnek ekranlar                              |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| **Liste** | Üst menü → (masaüstü) başlık + açıklama → bölüm başlığı + Filtreler → ürün ızgarası → alt bilgi                                                                                    | Keşfet, kategori sonuçları, arama sonuçları |
| **Detay** | Üst menü → breadcrumb → başlık bloğu (görsel + ad + özet + rozetler) → eylem butonları → içerik (galeri, katılımcılar, açıklama) + sağda bilgi kutusu → benzer ürünler → alt bilgi | Ürün detayı, katılımcı profili              |
| **Form**  | Üst menü → breadcrumb → tek sütun (en fazla 680px): başlık + açıklama → varsa durum kutusu → alanlar → buton grubu (ana solda, sonra ikincil, en sonda metin butonu "Vazgeç")      | Ürün ekle, giriş yap, kayıt, profil düzenle |
| **Durum** | Üst menü → ortada başlık + tek cümle + tek ana buton                                                                                                                               | 404, hata, erişim yok                       |

- İçerik genişliği en fazla `--page-max`, yan boşluk `--page-x`.
- **Katılımcı profili:** Detay şablonu, bilgi kutusu yok; bölümler ve sırası [§8 · Katılımcı profili](#katılımcı-profili)'ndedir.
- Bölümler arası `--space-8`; içerik kısa olsa da alt bilgi sayfanın dibinde durur (gövde `min-height: 100dvh`, `main` esner); Durum şablonunun içeriği `main` alanında dikey ortalanır; sayfa sonu ile alt bilgi arası `--space-12`.
- **Alt bilgi:** zemin `--color-panel`, üst çizgi, `--text-small` ikincil; solda logo (18px), yanında "021 x Divizyon ürün vitrini", sağda tema seçici.
- **Detay şablonunda bilgi kutusu** (`<aside>`): başlık "Ürün bilgileri"; satırlar Kategori, Olgunluk, Platform, Kaynak, Partner, Son güncelleme, Teknolojiler (rozet). Ürün bağlantıları başlık bloğunun altındaki eylem butonlarıdır: ilki ana, diğerleri ikincil.
- **Vitrin hero metni:** "Vitrin" başlığı ve "021 x Divizyon ürün vitrini" açıklaması (PO onayı, T-096). Mobilde hero görünmez; başlık yalnızca ekran okuyucuya okunur.

> **Giriş yap ekranı:** Hangi alanların ve giriş yollarının olacağına PO'lar karar verir. Görünüm **Form** şablonudur: tek sütun, etiketli alanlar, tam genişlik ana buton "Giriş yap", altında gerekirse metin bağlantıları. Form `--color-card` yüzeyinde, en fazla 480px genişliğinde bir kartın içindedir.

---

## 10. Logo

Kaynak: Divizyon marka dosyası. Marketplace'te iki logo kullanılır; marka dosyasındaki mor, pembe ve tek renkli alternatifler kullanılmaz.

| Logo         | Tema      | Harfler   | Turuncu   |
| ------------ | --------- | --------- | --------- |
| **Birincil** | Açık tema | `#232323` | `#FFB347` |
| **Dişi**     | Koyu tema | `#F5F5F5` | `#FFB347` |

İki logonun şekli aynıdır, yalnızca harf rengi değişir. Bu yüzden ikisi için tek bir bileşen kullanılır: `Logo` bileşeninin harfleri `currentColor` alır, renk de `--color-logo` tokenından gelir. Açık temada Birincil, koyu temada Dişi logo kendiliğinden görünür; tema değişince logo da değişir.

| Dosya                                                  | Repodaki yeri                  | Kullanım                                                                                                      |
| ------------------------------------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------- |
| `Logo.tsx`                                             | `src/shared/ui/Logo.tsx`       | Üst menü ve alt bilgi. Temaya göre Birincil/Dişi.                                                             |
| `icon.svg`                                             | `src/app/icon.svg`             | Tarayıcı sekmesi ikonu (Next.js dosya kuralı). Birincil kare ikon: koyu zemin üzerinde alt alta "Di viz yon". |
| `divizyon-logo-birincil.svg`, `divizyon-logo-disi.svg` | (isteğe bağlı) `public/brand/` | Bileşenin kullanılamadığı yerler (e-posta, dış belge). Açık zeminde Birincil, koyu zeminde Dişi.              |
| `divizyon-icon-birincil.svg`, `divizyon-icon-disi.svg` | (isteğe bağlı) `public/brand/` | Kare ikonun koyu ve açık zeminli halleri (paylaşım görseli, uygulama ikonu).                                  |

Kurallar:

- Turuncu `#FFB347` her iki logoda da sabittir. Amber vurgu rengiyle (`#E1A041`) aynı değildir; birbirinin yerine kullanılmaz.
- Yükseklik: üst menüde **26px**, mobilde **20px**, alt bilgide **18px**. 18px altında kullanılmaz. Genişlik oranla belirlenir (`width: auto`).
- Çevresinde en az logo yüksekliğinin yarısı kadar boşluk bırakılır.
- Renkleri değiştirilmez, döndürülmez, gerdirilmez; gölge ya da efekt eklenmez.
- Kare ikon 32px ve üzerinde okunur; 16px'te harfler seçilmez. Bu yüzden üst menüde kare ikon değil, yatay logo kullanılır.
- `<img src="…svg">` ile eklenen logo temaya göre değişemez; sitede her zaman `Logo` bileşeni kullanılır.

```tsx
import Link from "next/link";
import { Logo } from "@/shared/ui/Logo";
import styles from "./SiteHeader.module.css";

<Link href="/" aria-label="Divizyon Marketplace ana sayfa" className={styles.logo_link}>
  <Logo aria-hidden className={styles.logo} />
</Link>;
```

```css
/* SiteHeader.module.css */
.logo {
  height: 26px;
  width: auto;
  color: var(--color-logo); /* açık temada Birincil, koyu temada Dişi */
}
@media (max-width: 680px) {
  .logo {
    height: 20px;
  }
}
```

- Erişilebilirlik: Logo bir bağlantının içindeyse adı bağlantı taşır (`aria-label="Divizyon Marketplace ana sayfa"`), logoya `aria-hidden` verilir. Tek başına duruyorsa bileşenin kendi `aria-label="Divizyon"` değeri kullanılır.

---

## 11. Erişilebilirlik

- **Kontrast:** [§3 tablosu](#okunabilirlik-kontrast). Yeni renk çifti eklenirse 4.5:1 (normal yazı) / 3:1 (büyük yazı, arayüz öğesi) kontrol edilir. Bilinen sınır: açık temada amber yazı.
- **Tıklama alanı:** En az 24×24px (WCAG 2.2 AA); butonlar ve form alanları 40–44px.
- **Gerçek öğeler:** Tıklanan her şey `<button>` ya da `<a>`. `div`/`span` üzerine `onClick` yazılmaz.
- **İkon butonları:** `aria-label` zorunlu (ör. "Ara", "Aramayı kapat").
- **Odak:** Her etkileşimli öğede görünür odak (`--color-brand`, 2px). Odak çizgisi `outline: none` ile kaldırılmaz; yerine eşdeğer bir halka konur.
- **Açılır öğeler:** `aria-expanded`, Esc ile kapanma, kapanınca odak açan butona döner.
- **Formlar:** Her alanın `<label>`'ı; hata `aria-invalid` + `aria-describedby`; hata metni yalnızca renkle değil, ikon ve metinle.
- **Görseller:** Bilgi taşıyan görselde `alt`; süs görselinde `alt=""` ya da `aria-hidden`.
- **Hareket:** `prefers-reduced-motion` desteklenir (globals.css).
- **Dil:** `<html lang="tr">`.

---

## 12. Arayüz metinleri

- Arayüz metinleri **Türkçedir** ve kullanıcıya **"sen"** diye hitap eder ("Ne arıyorsun?", "Ürününü tanıt").
- **Butonlar fiille başlar** ve kısadır: "Ürün ekle", "Giriş yap", "Kaydet", "Filtreleri temizle".
- Başlıklar ve etiketler **cümle düzeninde**: yalnızca ilk harf ve özel adlar büyük.
- Domain terimleri `AGENTS.md · Alan sözlüğü`'nden alınır (ör. "Vitrin", "Ürün Sahibi", "Revizyon"). Sözlükte olmayan bir terim gerekiyorsa uydurulmaz, sorulur.
  - Not: Tema demosundaki "Sprint case" ve "Partner" rozetleri sözlükte yok; ürünün kaynak bilgisinin adı netleşince bu dosyadaki örnekler güncellenir.
- Hata mesajı ne olduğunu ve ne yapılacağını söyler: "En az 20 karakter olmalı, şu an 14".
- Boş durum metni bir sonraki adımı önerir.
- Tarih ve saat Europe/Istanbul saatinde gösterilir.

---

## 13. Kod kuralları (CSS Modules)

- Her bileşenin stili kendi dosyasındadır: `ProductCard.tsx` + `ProductCard.module.css`.
- `globals.css` yalnızca tokenları ve temel öğe stillerini içerir ([§7](#7-globalscss-kopyala)). Bileşen stili global dosyaya yazılmaz.
- Modül içinde yalnızca **token** kullanılır. İzin verilen sabitler yalnızca bu dosyada adı geçen ölçülerdir (ör. kart görseli 140px, avatar 34px).
- Satır içi stil (`style={{ … }}`) yazılmaz; dinamik değer gerekirse CSS değişkeni olarak verilir: `style={{ "--avatar-mix": "28%" } as React.CSSProperties}`.
- Carbon etkisi tek bir yerden gelir: `composes: carbon from "@/shared/ui/carbon.module.css";`
- Mobil kurallar her modülün sonunda tek `@media (max-width: 680px)` bloğundadır.
- Sınıf adları, kodun geri kalanıyla aynı biçimde **İngilizce snake_case** yazılır (`styles.product_card`).
- Ortak bileşenler `src/shared/ui/` altında durur. Yeni bir ortak bileşeni `shared/`'a taşımak `AGENTS.md · Klasör yapısı` gereği Tech Lead onayı ister.

### Hazır ortak parçalar (`src/shared/ui/`)

| Dosya                                       | İçerik                                                                                                                                                                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `layout.module.css`                         | Ortak düzen sınıfları: `stack` (dikey, `--space-4`), `stack_tight` (`--space-2`), `stack_loose` (`--space-8`), `row`, `muted`, `small`, `lead`, `prose`, `plain_list`, `box` (bilgi kutusu yüzeyi), `divider`, `skeleton` |
| `form.module.css`                           | Form alanı: `form`, `field` (içindeki alanları biçimler), `label`, `control`, `help`, `error`, `check`, `options`, `pair`, `actions`                                                                                      |
| `Button.tsx`, `Button.module.css`           | `<Button variant="primary\|secondary\|text\|icon" full compact>`; bağlantı buton görünümündeyse `buttonClass({ variant })`                                                                                                |
| `Notice.tsx`                                | Uyarı ve bildirim kutusu: `tone="info\|success\|error"`; `ErrorMessage` hata türüdür                                                                                                                                      |
| `TextField.tsx`                             | Etiketli alan, yardım ve hata metni                                                                                                                                                                                       |
| `badge.module.css`                          | `badges` (grup), `badge`, `accent` (vurgulu), `danger` (hata), `count` (sayaç)                                                                                                                                            |
| `dialog.module.css`                         | Onay penceresi yüzeyi ve iç dizilimi: `dialog`, `body`                                                                                                                                                                    |
| `LoadingBlock.tsx`                          | Yükleniyor iskeleti: `<LoadingBlock label="…" />` (`role="status"`, `aria-busy`, `--color-fill` blokları)                                                                                                                 |
| `table.module.css`                          | Tablo                                                                                                                                                                                                                     |
| `segmented.module.css`                      | Segment kontrolü                                                                                                                                                                                                          |
| `panel.module.css`, `useDisclosure.ts`      | Açılır panel görünümü ve davranışı (Esc, dışarı tıklama, `aria-expanded`)                                                                                                                                                 |
| `Breadcrumb.tsx`                            | Breadcrumb                                                                                                                                                                                                                |
| `Logo.tsx`, `ThemeSwitcher.tsx`, `theme.ts` | Logo ve tema                                                                                                                                                                                                              |
| `icons.tsx`                                 | Arayüz ikonları (`aria-hidden`, renk `currentColor`)                                                                                                                                                                      |
| `carbon.module.css`                         | Carbon etkisi                                                                                                                                                                                                             |

- Ekran okuyucuya okunup ekranda görünmeyen metin için global `visually_hidden` sınıfı kullanılır (globals.css).

Örnek: ana buton

```css
/* src/shared/ui/Button.module.css */
.button {
  composes: carbon from "./carbon.module.css";
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: var(--space-2);
  min-height: 42px;
  padding: 0 18px;
  border-radius: var(--radius);
  font-weight: 600;
  white-space: nowrap;
  cursor: pointer;
}
.primary {
  background: var(--color-primary);
  color: var(--color-on-primary);
  border: 0;
}
/* .button.primary: carbon.module.css'in yüklenme sırasından bağımsız olarak kazanır */
.button.primary::before {
  background: var(--color-primary-bar);
}
.primary:hover {
  background: var(--color-primary-hover);
}
.secondary {
  background: transparent;
  color: var(--color-text);
  border: 1px solid var(--color-border);
  font-weight: 500;
}
.secondary:hover {
  background: var(--color-tint);
}
.button:disabled {
  opacity: 0.45;
  cursor: default;
}
.button:disabled::before {
  display: none;
}

@media (max-width: 680px) {
  .compact {
    min-height: 40px;
    padding: 0 12px;
    font-size: 14px;
  }
}
```

```tsx
// src/shared/ui/Button.tsx
import type { ButtonHTMLAttributes } from "react";
import styles from "./Button.module.css";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
  compact?: boolean;
};

export function Button({ variant = "primary", compact, className, ...props }: Props) {
  const classes = [styles.button, styles[variant], compact && styles.compact, className]
    .filter(Boolean)
    .join(" ");
  return <button type="button" className={classes} {...props} />;
}
```

---

## 14. Güncel tutma kuralı ve PR kontrol listesi

Bu dosya sitenin kural kitabıdır. Kod ile dosya birbirini tutmazsa tutarlılık bozulur. Bu yüzden:

1. **Yeni bir bileşen, renk, boşluk, ölçü ya da kural eklenir veya değiştirilirse bu dosya aynı PR'da güncellenir.**
2. **Bu dosyada olmayan bir değer koda yazılmaz.** Yeni renk ya da ölçü gerekiyorsa önce buraya token olarak eklenir, kod o token'ı kullanır.
3. Tasarım kararı gerektiren değişiklikler (yeni renk, yeni bileşen türü, tema değişikliği) PO onayıyla yapılır; PR açıklamasında onay belirtilir.

PR açıklamasına eklenecek kontrol listesi:

```md
### Tasarım kuralları

- [ ] Yeni bir bileşen, renk ya da ölçü ekledim / değiştirdim → DESIGN.md'yi bu PR'da güncelledim (yoksa işaretle: değişiklik yok)
- [ ] Kodda sabit `#hex`, ölçek dışı boşluk ya da satır içi stil yok; tüm değerler token
- [ ] Açık ve koyu temada, masaüstü (>680px) ve mobilde (≤680px) baktım
- [ ] Klavye ile gezilebiliyor, odak görünüyor, ikon butonlarında `aria-label` var
```

---

_Son güncelleme: 17 Aralık 2026 (katılımcı profili: yetkinlik rozetleri, birlikte çalıştıkları) · Kaynak taslaklar: "Asıl açık tema", "Asıl koyu tema" (tema demosu ortak panosu)_
