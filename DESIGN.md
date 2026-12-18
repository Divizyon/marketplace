# Divizyon Marketplace · Tasarım Kuralları ("Amber Raf")

Bu dosya arayüzün tek görsel kaynağıdır. Değerler `src/app/globals.css` tokenlarında durur; bileşenler yalnız token kullanır, koda ham renk ya da süre yazılmaz.

**Fikir:** Marketplace bir ürün vitrinidir. 021 x Divizyon ekiplerinin ürünleri telefondaki uygulamalar gibi sunulur: her ürünün kare ikonu, "İncele" düğmesi ve kendi ürün sayfası vardır. Yapı iOS App Store'dan ödünç alınır (sol kenar çubuğu, raflar, bilgi şeridi), görünüm Divizyon'un amberinden ve siyah/beyaz nötrlerinden gelir.

**Eski tasarım referans değildir.** Sol amber "Carbon" çizgisi, üst menü + açılır kategori paneli, köşeli kenarlıklı kart ızgarası bir daha kullanılmaz.

---

## 1. İlkeler

1. **Ürün önde, kabuk geride.** Ürün ikonu, kapak ve ad sayfanın en güçlü öğesidir; menüler sakin yüzeylerdir.
2. **Tek vurgu: amber.** Amber birincil düğme, seçili durum, küçük vurgu metni ve odak halkasıdır. Başlıklarda tek kelimeyi amber yapmak yasak.
3. **Kenarlık yerine kıl çizgisi ve yüzey.** Kutular `--color-hairline` iç gölgesi ve dolgu farkıyla ayrılır; 1px gri kenarlık kalmadı.
4. **Hareket bir şey anlatır.** Her animasyonun nedeni vardır: nereden geldi (ikon dönüşümü), ne değişti (seçili hap), basıldı mı (scale .97).
5. **Türkçe, cümle düzeni.** BÜYÜK HARF etiket, üst etiket (eyebrow), "A · B · C" meta dizisi, her bağlantının sonunda ok yok.

## 2. Tema

Açık, koyu ve sistem. Değerler `:root` (açık), `prefers-color-scheme: dark` ve `[data-theme]` bloklarında. Tema seçici: kenar çubuğunun en altında, hesabın solunda tek yuvarlak düğme (44px); her basış Açık → Koyu → Sistem sırasıyla geçer, ikon şimdiki seçimi gösterir (güneş, ay, monitör). Güneş ↔ Ay geçişi tek ilerleme değeriyle (`--duration-theme-icon` 720ms, `--ease-theme`) kesintiye açık SVG dönüşümüdür: ışınlar saat yönünde dönerken diske çekilir, hilal iki dairesel yayla oyulur ve üç krater sırayla bulanıktan nete odaklanır; Sistem geçişinde bulanıklık yoktur (aynı `--duration-theme-icon` 720ms ve `--ease-theme`; güneş ↔ ay ile hız farkı yoktur): Koyu → Sistem'de kraterler solar ve hilal tam daireye dolduktan sonra halka yuvarlatılmış dikdörtgen aşamasında belirgin bir eğimle (20°) açılıp monitör tamamlandığında tam 0°'ye oturur, ayağı uzar; Sistem → Açık'ta monitör ayağı toplanıp ekran katı daireye dönüşürken aynı eğimle dairede 0°'ye sönümlenir ve ışınlar bu daireden dışa açılır. Görünen açık/koyu tema değiştiğinde (hem koyu→açık hem açık→koyu) tema düğmesinden 860ms (`--duration-theme-page`) üç evreli organik dalga başlar: yeni renk önce düğmenin merkezinden küçük bir damla gibi çıkıp sol-alt köşeyle birlikte alt çubuğun üstündeki referans yayına kadar dolar, ardından ön dalga sağ-üste doğru ekranı süpürürken sol-alt bölge organik bir ters dalgayla kısa süreliğine eski rengine çekilir, son olarak referans çizgisi sol-alt köşeye geri dönüp yeni renkle kapatır; tema düğmesi bu katmanın üstünde net ve tıklanabilir kalır ve geçiş yarıda yeni tıklamayla kesilebilir. Azaltılmış harekette dalga ve dönüş kalkar, yalnızca 150ms (`--duration-theme-reduced`) sade opaklık geçişi kalır. Mobilde Hesap sayfasında segment kontrolü. Hesap menüsünde ve sayfa altında tekrarlanmaz.

## 3. Renk tokenları

| Token                                 | Açık              | Koyu              | Kullanım                                             |
| ------------------------------------- | ----------------- | ----------------- | ---------------------------------------------------- |
| `--color-bg`                          | #f7f8f9           | #000000           | Sayfa zemini                                         |
| `--color-card`                        | #ffffff           | #151515           | Kart, pencere, açılır panel                          |
| `--color-fill`                        | #eef0f2           | #202020           | Form alanı, ikincil düğme, iskelet, segment kanalı   |
| `--color-text` / `--color-text-muted` | #111317 / #4a4e55 | #fff / #b8b8b8    | Metin                                                |
| `--color-accent`                      | #e1a041           | #e1a041           | Birincil düğme zemini, seçili durum                  |
| `--color-accent-text`                 | amber %55 + siyah | amber             | Zemin üstünde amber metin (AA)                       |
| `--color-tint`                        | amber %13         | amber %13         | Seçili satır, bilgi kutusu, odak halkası             |
| `--color-hairline`                    | metin %9          | metin %9          | Ayırıcı ve yüzey kenarı                              |
| `--color-pressed`                     | metin %6          | metin %6          | Hover/basılı satır                                   |
| `--material`                          | zemin %78         | zemin %78         | Bulanık yüzen katman (sekme çubuğu, mobil üst çubuk) |
| `--scrim`                             | siyah .42         | siyah .66         | Pencere/sheet arkası                                 |
| `--color-danger` / `--color-success`  | #b42318 / #1a7f37 | #ff8a80 / #56d364 | Durum                                                |

Amber üstündeki metin siyahtır (`--color-on-primary`). Açık temada amber metin her zaman `--color-accent-text`.

## 4. Tipografi

- **Gabarito** (`--font-display`): başlıklar, ürün adları, bilgi şeridindeki büyük değerler. 800 ağırlık, negatif aralık (-0.02em … -0.04em), sıkı satır yüksekliği.
- **Manrope** (`--font-sans`): gövde, etiket, düğme.
- Ölçek: hero 56/34, h1 40/32, h2 26/22, h3 18, lead 17, body 15, small 13, caption 12 (masaüstü/mobil).
- Mobilde form alanı yazısı en az 16px (iOS yakınlaştırmasın).

## 5. Yerleşim

- **Kabuk:** masaüstünde solda 256px yapışkan kenar çubuğu (marka, arama, ana bağlantılar: Vitrin, Kategoriler, Koleksiyonlar, İstatistikler, altında küçük "Listeler" grup başlığıyla Yeni çıkanlar, En çok bakılanlar, Koleksiyonların gözdesi, Son güncellenenler; "Ürün ekle"; en altta tema düğmesi + hesap yan yana, "Giriş yap" küçük yazıyla). Arama kapalıyken yalnız büyüteç kadar (40px) bir kutudur, alanda yazı (placeholder) yoktur; tıklayınca ya da fare üzerine gelince (`hover:hover`, `pointer:fine`) soldan sağa açılan perdeyle (`clip-path`, `--duration-slow`) tam genişliğe açılır, boşken odak ve fare gidince kapanır. Marka sol üstte vektörel SVG "Marketplace" yazısı (`public/brand/marketplace-light.svg` / `marketplace-dark.svg`, 480×77) + yanında caption boyunda "by Divizyon"; Vitrin'de büyük başlık köşeye varana kadar marka gizlidir ve kenar çubuğu öğeleri (arama, bağlantılar, tema) onun yerine kadar yukarıda durur; uçuş başlarken öğeler birlikte aşağı kayıp yer açar; "by Divizyon" yazı vardığında soldan sağa açılan perdeyle (`clip-path`) gelir. Diğer sayfalarda marka, "by Divizyon" ve öğeler hareketsiz durur (`--duration-base`, `--ease`; uçuştan kısa, yazı gelmeden yer açılır), yazı varınca marka görünür. Sayfa altında alt bilgi (footer) yoktur., sağda içerik (`--page-max` 1180px, `--page-x` yan boşluk). "Ürün ekle" yalnız oturum açmış kişiye görünür.
- **Kenar çubuğu menüsü ("menü tekerleği"):** tıklanan alan sabit durur, görünen kısım kayar (kenarda titreme olmaz). Fareyle seçili olmayan satıra gelince satır ve komşuları sağa kayar (yatay 420ms `--ease-spring`, dikey itme ve ölçek 260ms `--ease`), hover hapı soldan sıkışır (sağ kenar bölücüye çarpmaz), boş kalan solda yer tutucu nokta belirir, ikon 1.28 büyür ve etiket ölçeklenmeden 3px sağa kayar (`--duration-icon`). Seçili zemin tek parçadır; satırlar arasında dikeyde 260ms `--ease` ile kayar, tekerlekte kendi satırına uyar. Seçili satırın üzerindeyken tekerlek kapalıdır. Azaltılmış harekette kayma, ölçek ve büyüme düşer; yalnız renk ve opaklık kalır.
- **Mobil (≤680px, tek kırılma noktası):** üstte yarı saydam çubuk (marka + arama), altta sekme çubuğu (Vitrin, Kategoriler, Top, Koleksiyonlar, Hesap). İlk dördü sayfa açar; yalnız Hesap alt sayfadır (Sheet). İçerik altı `--tabbar-h` + güvenli alan kadar boşluk bırakır.
- Boşluk ölçeği 4/8: `--space-1 … --space-16`.

## 6. Şekil, gölge

- Yarıçap hiyerarşisi: `--radius-sm` 12 (alan, küçük kutu), `--radius` 20 (kart, satır), `--radius-lg` 28 (pencere, hikâye kartı), `--radius-full` (hap, düğme), `--radius-icon` 23% (ürün ikonu, sincap köşe hissi).
- Gölge yalnız yüzen katmanda: `--shadow-card` (kart), `--shadow-lift` (pencere, sheet), `--shadow-popover` (menü). Koyu temada gölge yerine kıl çizgisi.

## 7. Hareket

| Token                      | Değer                        | Kullanım                                                              |
| -------------------------- | ---------------------------- | --------------------------------------------------------------------- |
| `--duration-theme-hover`   | 100ms                        | Tema düğmesi hover zemini ve ikon rengi                               |
| `--duration-hover`         | 130ms                        | Menü hover hapı, tema düğmesi basma ölçeği, renk                      |
| `--duration-theme-reduced` | 150ms                        | Azaltılmış harekette tema opaklık geçişi                              |
| `--duration-fast`          | 160ms                        | Basma, hover, renk                                                    |
| `--duration-dot`           | 180ms                        | Menü yer tutucu nokta opaklığı                                        |
| `--duration-icon`          | 230ms                        | Menü ikon büyümesi, etiket kayması                                    |
| `--duration-base`          | 240ms                        | Açılır menü, segment, satır                                           |
| `--duration-wheel-y`       | 260ms                        | Menü tekerleği dikey itme, ölçek, basma, seçili zemin y, nokta ölçeği |
| `--duration-slow`          | 420ms                        | Pencere, sheet, sayfa geçişi, menü yatay kayma                        |
| `--duration-theme-icon`    | 720ms                        | Tema düğmesi ikon dönüşümü (güneş ↔ ay ↔ monitör)                     |
| `--duration-theme-page`    | 860ms                        | Tema geçişi organik dalga yayılımı + referans çizgisi geri dolumu     |
| `--ease`                   | cubic-bezier(.23,1,.32,1)    | Giriş/çıkış (varsayılan)                                              |
| `--ease-in-out`            | cubic-bezier(.77,0,.175,1)   | Ekranda yer değiştirme                                                |
| `--ease-drawer`            | cubic-bezier(.32,.72,0,1)    | Sheet, ikon dönüşümü                                                  |
| `--ease-spring`            | cubic-bezier(.34,1.56,.64,1) | Menü tekerleği yatay kayma, nokta ölçeği (yay)                        |
| `--ease-theme`             | cubic-bezier(.45,0,.55,1)    | Tema ikonu dönüşümü                                                   |

Kurallar:

- Yalnız `transform`, `opacity` (gerekirse `clip-path`, `filter`). `transition: all` yok.
- Basılabilen her öğe `:active { transform: scale(.97) }`.
- Hover yalnız `@media (hover:hover) and (pointer:fine)` içinde.
- Kap başına tek giriş; liste girişinde eşit olmayan, toplamı ~300ms'yi geçmeyen gecikme (`--i` ile).
- Klavye ile açılan ve günde yüz kez kullanılan yüzeyler (arama sonuçları, menü satırları) animasyonsuz ya da çok kısa.
- `prefers-reduced-motion: reduce`: hareket düşer, yalnız opaklık kalır.

İmza hareketleri:

1. **İkon dönüşümü:** listedeki ürün ikonu ürün sayfasının ikonuna dönüşür (`<ViewTransition name="icon-<slug>" share="icon-morph">`, 420ms drawer eğrisi).
2. **Sayfa yükleme:** iskelet aşağı kayıp çıkar, içerik yukarı kayarak girer (`exit="slide-down"`, `enter="slide-up"`).
3. **Seçili göstergesi:** sekme çubuğundaki seçili zemin motion `layoutId` yayıyla kayar; kenar çubuğunda tek parça CSS katmanı dikeyde 260ms `--ease` ile kayar, yatayda tekerleğe uyar.
4. **Sheet:** alttan yay ile gelir, tutamaktan sürükleyerek kapanır (hız > 500 ya da yarı yükseklik).
5. **Kenar çubuğu menüsü ("menü tekerleği"):** tıklanan alan sabit kalır; seçili olmayan satırın üzerine gelince satır ve komşuları yatayda 420ms `--ease-spring` ile, dikeyde ve ölçekte 260ms `--ease` ile kayar; hover hapı soldan sıkışır, boş kalan solda nokta belirir, ikon 1.28 büyür, etiket 3px sağa kayar. Seçili satırın üzerindeyken tekerlek çalışmaz; azaltılmış harekette yalnız renk ve opaklık kalır.

### Açılış animasyonu

Site tam yüklemede (istemci gezintisinde değil) bir kez, sayfanın üstünde tam ekran SVG sahneyle açılır (`SiteIntro`, `site-intro.ts`; kaynak: açılış demosu). Koyu temada "Fikir 1 · beyaz" (beyaz zemin, borudan turuncu sıvıyla dolan logo, 5.75 sn), açık temada "2c · yay" (siyah zemin, Z'den çıkan kalem eskizi, harfler kendi yaylarıyla oturur, 5.45 sn). İkisi de aynı bitişle kapanır: harf boşlukları alttaki sayfaya açılır, logo Z'nin merkezine doğru ekrana yaklaşır ve sahne DOM'dan kalkar. Sahnenin zemini ilk boyamadan CSS ile gelir (site önce görünmez). Azaltılmış harekette hiç oynamaz.

## 8. Bileşenler

- **Ürün ikonu (`AppIcon`):** sm 44 / md 64 / lg 96 / xl 128. Kapak varsa ortadan kırpılır, yoksa adın baş harfi altı tondan birinde (`toneOf`, `tone.module.css`).
- **Uygulama satırı (`ProductCard`):** ikon, ad (2 satır), özet (2 satır), kategori + olgunluk hapı, platform; sağda gri "İncele" hapı. Satırlar arasında ikondan sonra başlayan kıl çizgisi.
- **Büyük kart (`ProductTile`):** 16:10 kapak, kategori (amber metin), ad, özet, altta küçük ikon + amber "İncele". Vitrinde ilk üç ürün.
- **Raf:** başlık bağlantısı "Başlık ›" + "Tümünü gör"; yatay kaydırmalı, snap'li ızgara. Mobilde kenara kadar taşar.
- **Hikâye kartı (`FeaturedCollection`):** tam genişlik kapak, alt gölge geçişi, beyaz başlık, altında ürün satırları.
- **Koleksiyon afişi (`CollectionCard`):** 3:4 kapak, alt gölge, beyaz ad ve "N ürün".
- **Düğme:** hap biçimi, en az 44px. `primary` amber, `secondary` dolgu, `get` küçük gri hap + amber metin, `text`, `icon` (44px yuvarlak). Devre dışı: opaklık .5.
- **Form alanı:** dolgu zemin, kenarlıksız, 48px; odakta kart zemini + amber kenar + 4px amber halka.
- **Segment kontrolü:** dolgu kanal, seçili parça kart zemininde yükselir.
- **Rozet (`badge`):** hap; `accent` (amber çerçeve), `danger`, `count`.
- **Bildirim (`Notice`):** dolgu kutu, bilgi = amber tint, hata = kırmızı tint, hafif iniş.
- **Pencere (`dialog`):** 560px kart, bulanık karartı, `@starting-style` ile büyüyerek açılır.
- **Tablo:** kart içinde, başlık satırı dolgu zeminli, satır hover'ı `--color-pressed`.
- **Konum çubuğu (`Breadcrumb`):** amber geri bağlantı + chevron, son adım tek satırda kısalır.

## 9. Sayfa şablonları

- **Vitrin (/):** ortalanmış büyük "Marketplace" marka başlığı (h1; 48px'ten fazla kaydırınca küçülerek sol üst köşedeki marka yerine uçar, 16px'in altına dönünce geri gelir. Uçuş kaydırma miktarına değil süreye bağlıdır: 560ms, `--ease` eğrisi; yarıda yön değişirse bulunduğu yerden döner. Menü geçişinde de uçar: Vitrin'den başka menüye geçerken yazının kopyası başlığın yerinden köşeye uçar (kenar çubuğu öğeleri aşağı kayar, "by Divizyon" perdeyle gelir); menüden Vitrin'e dönünce köşeden başlığa uçar. Köşeye yerleşirken kopya kalkmadan önce köşedeki görselin çözülmesi (`decode`) ve bir kare çizilmesi beklenir; köşe hiç boş görünmez. Siteye doğrudan Vitrin'den girilirse uçuş yoktur. Azaltılmış harekette uçmaz, solar), hikâye kartı, koleksiyon rafı, kişisel raflar, liste rafları (Yeni çıkanlar, En çok bakılanlar, Koleksiyonların gözdesi, Son güncellenenler: ilk 8 ürün yatay şerit, başlık ve "Tümünü gör" listeye gider; boş liste çizilmez), "Tüm ürünler": kategori hap satırı, Filtreler paneli, sıralama; ilk üç ürün büyük kart, gerisi uygulama satırı.
- **Ürün sayfası:** baş (xl ikon, ad, özet, ekip, dönem; sağda birincil bağlantı ve paylaş), bilgi şeridi (Kategori, Olgunluk, Platform, Teknoloji, Güncelleme: küçük etiket / büyük değer / alt satır), Görseller rafı, Hakkında ("Devamını oku"), video, Ürün ekibi, Ürün bilgileri ızgarası (3/2/1 sütun).
- **Kategoriler (/categories):** büyük başlık; satırlar: 44px ton karesinde kategori ikonu (`CategoryGlyph`), ad (2 satıra kadar), "N ürün" ya da "Henüz ürün yok", chevron. Satırlar arasında ikondan sonra başlayan kıl çizgisi; masaüstünde 2-3 sütun, mobilde tek. Satır vitrini o kategoriyle süzer.
- **Top listeler (/top):** başlık seçili listenin adıdır. Liste seçimi masaüstünde kenar çubuğundadır; segment sekmeler yalnız mobilde görünür (kısa adlar Yeni/Gözde/Güncel). Kategori seçimi; seçim adreste durur. Sıra: numara (ilk üçü amber metin), md ikon, ad, kategori, sıralama ölçütü (tarih ya da koleksiyon sayısı), "İncele". Masaüstünde iki sütun, numaralar yukarıdan aşağı akar.
- **İstatistikler (/stats):** kartlar. Başta "Son 6 ayda N ürün yayımlandı" cümlesi ve aylık sütunlar; altında bilgi şeridi (Toplam ürün, Ekip, Kategori, Koleksiyonlarda); en altta kategoriye ve olgunluğa göre yatay çubuklar. Grafikler tek seri, tek amber ton, değerler yazılı; her grafiğin ekran okuyucu için gizli tablo karşılığı vardır. Sayılar açılışta sayar (CSS `@property`), çubuklar sırayla büyür; azaltılmış harekette doğrudan son hal.
- **Yönetim ekranları (İnceleme, Atölye):** aynı kabuk; sayfa başlığı h1 + kısa açıklama, araç satırı, tablo ya da satır listesi. Gösterişten çok düzen.

## 10. Erişilebilirlik

**Tab ile gezinme kapalı** (ürün sahibi kararı, 18 Aralık 2026): Tab tuşu sitenin tamamında yok sayılır; klavyeyle bağlantılar arasında dolaşılamaz. AA kontrast (amber metin yalnız `--color-accent-text`), 44px dokunma hedefi, görünür odak halkası (`:focus-visible` amber), sheet ve pencerede odak tuzağı + Esc, azaltılmış hareket ve şeffaflık tercihleri.

## 11. Metin

Türkçe, cümle düzeni, kısa. Düğme ne yapacağını söyler ("Ürün ekle", "Koleksiyonu incele"). Hata ne olduğunu ve ne yapılacağını söyler, özür dilemez.

## 12. Kod kuralları

- CSS Modules; global CSS yalnız token ve temel.
- Sunucu bileşeni varsayılan; `"use client"` yalnız etkileşim için.
- Animasyon: CSS (geçiş, `@starting-style`, keyframe) önce; yay, sürükleme, `layoutId` için `motion/react`. İkonlar `lucide-react`.
- Geliştirme önizlemeleri `src/app/dev/*` altında sahte veriyle; üretimde `notFound()`.
