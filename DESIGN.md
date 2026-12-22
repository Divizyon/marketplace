# Divizyon Marketplace · Tasarım Kuralları ("Amber Raf")

Bu dosya arayüzün tek görsel kaynağıdır. Değerler `src/app/globals.css` tokenlarında durur; bileşenler yalnız token kullanır, koda ham renk ya da süre yazılmaz.

**Fikir:** Marketplace bir ürün vitrinidir. Divizyon ekiplerinin ürünleri telefondaki uygulamalar gibi sunulur: her ürünün kare ikonu, "İncele" düğmesi ve kendi ürün sayfası vardır. Yapı iOS App Store'dan ödünç alınır (sol kenar çubuğu, raflar, bilgi şeridi), görünüm Divizyon'un amberinden ve siyah/beyaz nötrlerinden gelir.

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
| `--color-bg`                          | #f7f8f9           | #141416           | Sayfa zemini                                         |
| `--color-card`                        | #ffffff           | #1f1f22           | Kart, pencere, açılır panel                          |
| `--color-fill`                        | #eef0f2           | #2a2a2d           | Form alanı, ikincil düğme, iskelet, segment kanalı   |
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
- **Kenar çubuğu menüsü** Gabarito'dur, sayfa metninden böyle ayrılır: grup başlıkları h3 boyunda 800 ve `--color-text`, satırlar gövde boyunda 500 (seçili 600).
- Ölçek: hero 56/34, h1 40/32, h2 26/22, h3 18, lead 17, body 15, small 13, caption 12 (masaüstü/mobil).
- Mobilde form alanı yazısı en az 16px (iOS yakınlaştırmasın).

## 5. Yerleşim

- **Kabuk:** masaüstünde solda 256px yapışkan kenar çubuğu (marka, arama, en üstte "Birimler" grup başlığıyla Tümü (ızgara ikonu), Yazılım (kod), Yeni Medya (klaket), Animasyon (film şeridi): tek seçimdir, seçili birim satırı sayfa seçimiyle aynı tint zemindedir ama kendi satırında sabit durur, kayan sayfa zemininden ayrıdır; altında "Keşfet" başlığıyla ana bağlantılar: Vitrin, Kategoriler, Koleksiyonlar, İstatistikler, altında "Listeler" grup başlığıyla Yeni çıkanlar, En çok bakılanlar, En çok beğenilenler (başparmak ikonu), Koleksiyonların gözdesi, Son güncellenenler, Kaydettiklerin, Son baktıkların (son ikisi kişinin bu tarayıcıdaki listeleri, `/saved` ve `/recent`; aynı menü tekerleği hareketi; yalnız oturum açmış kişiye görünür); "Ürün ekle"; en altta tema düğmesi + hesap yan yana, "Giriş yap" küçük yazıyla). Kenar çubuğu üst satırdaki düğmeyle (`ChevronLeft`; kapalıyken 180° döner, yönü `html[data-sidebar]` özniteliğinden okunur ki sayfa yüklenirken takla atmasın; fareyle üzerine gelince turuncuya döner ve 2px kayar) 72px'e daraltılabilir: kapalıyken yalnız ikonlar görünür, grup başlıkları ince kıl çizgisine döner, bağlantılarda yerel `title` ipucu çıkar, arama ikonuna basınca kenar çubuğu açılıp odak aramaya geçer ve içerik alanı genişler (`--duration-base`, azaltılmış harekette geçişsiz; tercih `sidebar_collapsed` çerezinde ve `html[data-sidebar="collapsed"]` özniteliğinde tutulur; mobil değişmez). Arama kapalıyken yalnız büyüteç kadar (40px) bir kutudur, alanda yazı (placeholder) yoktur; tıklayınca ya da fare üzerine gelince (`hover:hover`, `pointer:fine`) soldan sağa açılan perdeyle (`clip-path`, `--duration-slow`) tam genişliğe açılır, boşken odak ve fare gidince kapanır. Marka sol üstte vektörel SVG "Marketplace" yazısı (`public/brand/marketplace-light.svg` / `marketplace-dark.svg`, 480×77) + solunda tema uygun Divizyon logosu (`public/brand/divizyon-light.png` / `divizyon-dark.png`, 32×32); "by Divizyon" yazısı yoktur; her sayfada sol üstte sabit durur, uçuş ya da giriş animasyonu yoktur. Sayfa altında alt bilgi (footer) yoktur., sağda içerik (`--page-max` 1180px, `--page-x` yan boşluk). "Ürün ekle" yalnız oturum açmış kişiye görünür; Program Ekibi'ne görünmez.
- **Kenar çubuğu menüsü ("menü tekerleği"):** tıklanan alan sabit durur, görünen kısım kayar (kenarda titreme olmaz). Fareyle seçili olmayan satıra gelince satır ve komşuları sağa kayar (yatay 420ms `--ease-spring`, dikey itme ve ölçek 260ms `--ease`), hover hapı soldan sıkışır (sağ kenar bölücüye çarpmaz), boş kalan solda yer tutucu nokta belirir, ikon 1.28 büyür ve etiket ölçeklenmeden 3px sağa kayar (`--duration-icon`). Seçili zemin tek parçadır; satırlar arasında dikeyde 260ms `--ease` ile kayar, tekerlekte kendi satırına uyar. Seçili satırın üzerindeyken tekerlek kapalıdır. Azaltılmış harekette kayma, ölçek ve büyüme düşer; yalnız renk ve opaklık kalır.
- **Mobil (≤680px, tek kırılma noktası):** üstte yarı saydam çubuk (marka + arama), altta sekme çubuğu (Vitrin, Kategoriler, Top, Koleksiyonlar, Hesap). Birim seçimi Vitrin, Kategoriler ve Top başında yatay kayan hap satırıdır (segment kanalı, ikonlu haplar Tümü/Yazılım/Yeni Medya/Animasyon, seçili hap kart zemininde); sekme çubuğu değişmez. İlk dördü sayfa açar; yalnız Hesap alt sayfadır (Sheet). Girişte Hesap ikonunun yerinde adın baş harfleri amber yuvarlakta durur. Üst çubuk aşağı kaydırınca yukarı kayıp gizlenir, yukarı kaydırınca geri gelir (`transform`, `--duration-base`, `--ease`); sayfanın ilk 64px'inde ve arama açıkken hep görünür, azaltılmış harekette yalnız solar. Sekme çubuğu ve masaüstü kenar çubuğu gizlenmez. İçerik altı `--tabbar-h` + güvenli alan kadar boşluk bırakır.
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
6. **Sayfa kaydırması:** fare tekerleği sayfayı süzülerek kaydırır (`SmoothScroll`, 120ms zaman sabitli üstel yavaşlama); sayfa içi bağlantılar ve listede başa dönüş de yumuşaktır. Dokunmatik yüzey, pencere, sheet ve kendi içinde kayan alanlar tarayıcının kaydırmasında kalır; sayfa değişiminde kayma olmaz.

### Açılış animasyonu

Oturumun ilk girişinde (aynı sekmede sonraki yüklemelerde ve istemci gezintisinde oynamaz; işaret `sessionStorage` "site-intro") sayfanın üstünde tam ekran SVG sahne açılır (`SiteIntro`, `site-intro.ts`). Logo yerine oturmuş hazır durur (0.3 sn), site hazır olunca (veri, yazı tipleri, akıcı kareler; en geç 5 sn) harf boşlukları alttaki sayfaya açılır, turuncu sayfa rengine döner, logo Z'nin merkezine doğru ekrana yaklaşır ve sahne DOM'dan kalkar (1.2 sn). İki tema aynı sahneyi oynar: açık temada siyah zemin ve açık harfler, koyu temada beyaz zemin ve koyu harfler; sayfaya girdiği renk temanın zeminidir. Sahnenin zemini ilk boyamadan CSS ile gelir (site önce görünmez). Depolama kapalıysa hiç oynamaz.

## 8. Bileşenler

- **Ürün ikonu (`AppIcon`):** sm 44 / md 64 / lg 96 / xl 128. Kapak varsa ortadan kırpılır, yoksa adın baş harfi altı tondan birinde (`toneOf`, `tone.module.css`).
- **Uygulama satırı (`ProductCard`):** ikon, ad (2 satır), özet (2 satır), kategori + olgunluk hapı, platform, varsa en sonda küçük başparmak + beğeni sayısı (0'da yok); sağda gri "İncele" hapı. Satırlar arasında ikondan sonra başlayan kıl çizgisi.
- **Büyük kart (`ProductTile`):** 3:1 kapak (`--cover-aspect`, `globals.css`; ürün kapak kuralıyla aynı, kırpılmadan görünür), kategori (amber metin), ad, özet, altta küçük ikon + amber "İncele".
- **Vitrin karuseli (`ShowcaseHero`):** vitrinde Editörün seçtikleri (Program Ekibi'nin işaretlediği Yayında ürünler, en son işaretlenen önde, en çok 5; işaretli ürün yoksa en yeni 5 ürün), kategori sayfasında en yeni 5 ürün; her biri tam genişlik afiş: kapak (yoksa ürün tonunda dev baş harf). Metin kapağı kapatmaz: sol altta, genişliğin en çok %62'si (520px); alt kenarda yükselen gölge (üst yarı açık) + sol altta yuvarlak gölge ve metin gölgesi (açık kapakta da okunur); amber hap (Editörün seçtiklerinde "Editörün seçimi", en yenilerde "Yeni çıkan"), ad (22–30px), 2 satır küçük özet, yarı saydam beyaz "İncele" hapı. Fare tekerleği afişler arasında birer birer geçer (aralıksız gelen olaylar tek hareket sayılır, 180ms); ilk afişte yukarı, son afişte aşağı tekerlek sayfayı kaydırır. Dokunmatikte ve yatay kaydırmada tarayıcının snap'li kaydırması. Sağ altta (mobilde ortada) bulanık zeminli 8px beyaz noktalar; görünen afişin noktası 1.5 büyüyüp amber olur (`transform` + renk, `--duration-base`). Elle kaydırmada en yakın afişin noktası büyür; noktayla ya da tekerlekle gidilirken ara noktalar büyümez. Seçili afiş yalnız kayma bitince değişir. Noktaya basınca o ürüne kayar (dokunma alanı 44px). Yalnız görünen afiş etkileşime açıktır (`inert`). Birden çok afiş varsa 5 saniyede bir kendiliğinden sonrakine aynı yumuşak kaymayla geçer (sondan başa döner); fare üstündeyken ya da klavye odağı içindeyken durur, her geçişte (elle ya da kendiliğinden) sayaç baştan başlar.
- **Poster rafı (`PosterStrip`):** 3:4 dikey kapak (`--radius`), altında ad (tek satır) ve yalnız kategori. Hover'da kapak yerinde 1.04 büyür (yukarı kalkmaz); şeridin her yanında pay olduğu için köşeler kırpılmaz. Kapaksız üründe ton zemininde baş harf. Başlıkta "Tümünü gör" yok; başlık bağlantısı listeye gider. Masaüstünde 6, ortada 4,4, mobilde 2,4 poster görünür. Fareyle bir posterin üzerinde 1,5 sn durulursa ayrıntı kartı açılır: posterin yerinden ve boyundan büyüyerek (`--duration-slow`, `--ease-drawer`) 340px yüzen kart; 16:10 kapak, sm ikon, ad, kategori + olgunluk hapı (tint zemin, amber metin), 3 satır özet. Düğme yoktur; kartın tamamı ürün sayfasını açar. Fare karttan çıkınca, kaydırınca ya da Esc ile kapanır. Dokunmatikte yalnız bağlantıdır.
- **Raf:** başlık bağlantısı "Başlık ›" + "Tümünü gör"; yatay kaydırmalı, snap'li ızgara, kaydırma çubuğu gizli. Koleksiyon rafında fare tekerleği rafı birer kart sağa sola kaydırır (`WheelStrip`); rafın ucunda tekerlek sayfayı kaydırır. Mobilde kenara kadar taşar.
- **Raf yığını (vitrin):** masaüstünde Yeni çıkanlar, En çok bakılanlar, Son güncellenenler ve Koleksiyonlar birer paneldir (zemin rengi, `--radius-lg`, kıl çizgisi). Kaydırdıkça raf üst çubuğun altında sabitlenir, sıradaki raf üstüne kayar; altta kalan 0,92'ye küçülüp solar. Hareket kaydırmaya bağlıdır, süresi yoktur. Klavyeyle örtülmüş rafa dönülürse raf öne çıkar. Mobilde, 640px'ten kısa pencerede, azaltılmış harekette ve kaydırmaya bağlı CSS animasyonunu desteklemeyen tarayıcıda raflar alt alta durur. Raflardan sonra "Tüm ürünler" normal akar.
- **Hikâye kartı (`CollectionStory`):** vitrin karuselinin sağında dikey kart: üstte kapak, alt gölge geçişi, amber hap, beyaz başlık, açıklama, "Koleksiyonu incele"; altında aynı kartta ilk üç ürün sm ikon + ad + kategori satırı. Karusel yoksa tüm genişliği alır.
  - **Alan koleksiyonları (`AreaCollections`):** Program Ekibi'nin alan seçtiği (Yazılım, Yeni Medya, Animasyon) yayındaki koleksiyonlar alan sırasıyla, aynı alanda başlık sırasıyla (en çok 9) aynı kartta döner; amber hap koleksiyonun alanıdır. Geçiş vitrin karuseliyle aynı yatay snap'li yumuşak kaymadır; her slayt kendi renk temasını taşır. İlk geçiş 7,5 saniyede (karuselden yarım tur sonra, iki kart aynı anda kaymaz), sonra 5 saniyede bir; sondan başa döner. Fare üstündeyken ya da klavye odağı içindeyken durur. Sağ altta bulanık zeminli 8px noktalar (görünen amber ve 1.5 büyük, dokunma alanı 44px). Yalnız görünen slayt etkileşime açıktır (`inert`).
  - **Öne çıkan koleksiyon (`FeaturedCollection`):** alan seçilmiş koleksiyon yoksa kartta öne çıkan koleksiyon durur; hap "Öne çıkan koleksiyon".
- **Koleksiyon afişi (`CollectionCard`):** 3:4 kapak, alt gölge, beyaz ad ve "N ürün".
- **Hesap düğmesi (`ProfileMenu`):** kenar çubuğunun altında amber yuvarlakta adın baş harfleri (ilk ve son kelime; ad yoksa e-postanın ilk harfi), yanında Ad Soyad (yoksa "Hesabım") ve e-posta. Girişten sonraki ilk sayfada üst satır bir kez "Hoş geldin, Ad" olur ve hafifçe iner; mobil Hesap sayfasının başında da aynı ad ve karşılama.
- **Düğme:** hap biçimi, en az 44px. `primary` amber, `secondary` dolgu, `get` küçük gri hap + amber metin, `text`, `icon` (44px yuvarlak). Devre dışı: opaklık .5.
- **Form alanı:** dolgu zemin, kenarlıksız, 48px; odakta kart zemini + amber kenar + 4px amber halka.
- **Segment kontrolü:** dolgu kanal, seçili parça kart zemininde yükselir.
- **Rozet (`badge`):** hap; `accent` (amber çerçeve), `danger`, `count`.
- **Bildirim (`Notice`):** dolgu kutu, bilgi = amber tint, hata = kırmızı tint, hafif iniş.
- **Pencere (`dialog`):** 560px kart, bulanık karartı, `@starting-style` ile büyüyerek açılır.
- **Tablo:** kart içinde, başlık satırı dolgu zeminli, satır hover'ı `--color-pressed`.
- **Konum çubuğu (`Breadcrumb`):** amber geri bağlantı + chevron, son adım tek satırda kısalır.

## 9. Sayfa şablonları

- **Vitrin (/):** görünür marka başlığı yoktur (marka sol üstte sabit; sayfanın h1'i "Marketplace" yalnız ekran okuyucu için), üst satır: solda vitrin karuseli (Editörün seçtikleri; işaretli yoksa seçili birimin en yenileri), sağda alan koleksiyonlarının (yoksa öne çıkan koleksiyonun) dikey hikâye kartı (yaklaşık 2,35 : 1, 460px yükseklik; 960px altında alt alta), kişisel raflar, liste rafları, her biri içeriğine göre ayrı biçimde (başlık listeye gider; boş liste çizilmez): Yeni çıkanlar büyük kart şeridi (`ProductTile`, masaüstünde 3, mobilde 1,2 kart görünür, ilk 10 ürün), En çok bakılanlar numaralı sıra (Top listeler satırı, iki sütun, ilk 6 ürün), Son güncellenenler ikon satırı şeridi (md ikon, ad, "Güncellendi <tarih>", ilk 10 ürün), koleksiyon rafı (ürünlerden sonra), "Tüm ürünler" (başlık yalnız ekran okuyucu için; arama ve filtre sonucunda başlık görünür): dönem sekmesi ve sayfalama yok; dönemler alt alta bölümlerdir, en yeni dönem üstte (sıra dönem verisinden: başlangıç tarihi yeniden eskiye). Her bölümün başlığı dönem adıdır (h2 boyunda), altında kategori sayfasıyla aynı sade satırlar ve olgunluk bölümleri; boş olgunluk grubu ve filtreyle eşleşen ürünü olmayan dönem çizilmez, dönemi olmayan ürün bu listede yer almaz (arama ve kategori sayfasında görünür). İlk açılışta en yeni dönem gelir; liste sonuna yaklaşınca sıradaki dönem yüklenir (yüklenirken "Dönem yükleniyor…", hata olursa mesaj ve "Yeniden Dene"; dönem kalmayınca tetikleyici kalkar; betik kapalıyken yalnız ilk dönem görünür). Filtre paneli, kategori hapları ve sıralama yok; adresteki seçimler ve sıralama korunur ve bütün bölümlere uygulanır, aktif filtre etiketi kaldırılınca liste ilk dönemden yeniden kurulur; adresteki eski `period` parametresi yok sayılır. Arama sonuçları ve kategori sayfası sayfalıdır (Önceki / Sonraki). Dönem etiketleri (kart, ürün sayfası, ekip sayfası, istatistik) düz metindir, bağlantı değildir.
- **Ürün sayfası:** baş (xl ikon, ad, özet, göz ikonu + son 30 günün görüntülenmesi, dönem; sağda birincil bağlantı ve paylaş: "Beğen" (ikincil düğme, başparmak; basılıyken "Beğendin", amber metin, dolu ikon), "Kaydet" (kalp), bağlantıyı kopyala), Geliştiren ekip (başın hemen altında, kıl çizgisiyle ayrılır: ekip adı h3 boyunda, ekip sayfasına bağlantı; altında ürün ekibi üyeleri), Görseller rafı, Hakkında ("Devamını oku"), video, bilgi şeridi (Kategori, Olgunluk, Platform, Teknoloji, Beğeni (sayı, alt satır "kişi beğendi"), Güncelleme: küçük etiket / büyük değer / alt satır), Yorumlar (girişliye form, girişsize giriş bağlantılı bilgi kutusu; satır: baş harfli ton yuvarlak, ad, tarih, düz metin; yazanın bekleyen ve reddedilen yorumu yalnız ona, rozetle ve "Sil"le; onaylılar en yeni üstte; Program Ekibi onaylı her yorumda "Kaldır" görür (metin düğme, tehlike rengi, isteğe bağlı gerekçeli onay penceresi); gönderim hatası, günlük sınır dahil, alanın altında), "Beğen" ürün ekibi üyesine çizilmez, Ürün bilgileri ızgarası (3/2/1 sütun).
- **Birim seçimi:** adreste `?birim=yazilim|yeni_medya|animasyon` ve çerezde durur; sayfalar arasında korunur, "Tümü" ikisini de temizler. Vitrin, Kategoriler, Top listeleri ve site araması seçili birimin kategorileriyle süzülür (Koleksiyonlar ve İstatistikler süzülmez).
- **Kategoriler (/categories):** büyük başlık; yalnız aktif kategoriler. Birim seçiliyse yalnız o birimin kartları, "Tümü"de kartlar birim başlıklarıyla (h3 boyu) gruplu; App Store kategori kartları gibi 16:10 görsel kartlar (`--radius`), görsel önde (görselin içinde ad yazılıdır, kartta ayrıca yazı yok; ad yalnız ekran okuyucuya kalır). Görseli olmayan kartta ad sol altta, beyaz, alt kenarda yumuşak gölgeyle. Görseller `public/categories/<ad>.jpg` (web, mobil, yapay, blockchain, arac, diger; kategori adındaki kelimeyle eşleşir); görseli olmayan ya da yüklenemeyen kategori ürün tonunda sağ üstte büyük ikonla çizilir. Her birimin "Diğer" kategorisi kendi görselini kullanır (T-160). Hover'da görsel 1.04 büyür. Masaüstünde 4, ortada 3, mobilde 2 sütun. Kart vitrini o kategoriyle süzer.
- **Uygulama satırları (`CategoryRows`, vitrin ve kategori sayfası):** olgunluğa göre küçük bölümler; satırda yalnız ad, kategori adı, betaysa "Beta" ve göz ikonuyla son 30 günün görüntülenmesi (küçük, soluk; "1,2 B" gibi kısaltılır); ayrıntı aşağıda Kategori sayfasında.
- **Kategori sayfası (/?category=…):** tek kategori seçilip arama yokken vitrin listesi kategori sayfası gibi açılır (koleksiyon ve filtre satırı yok; kategori kenar çubuğundan ya da Kategoriler'den seçilir): başlık kategori adı (h1 boyu), altında o kategorinin en yeni 5 ürünü vitrin karuselinde (yalnız 1. sayfada ve "En Yeni" sıralamasında, sonuç listesinin ilk beşinden). Sonra olgunluğa göre küçük bölümler (Yayında olanlar, Beta sürümündekiler, Demolar, Durdurulanlar, Diğerleri; h3 + tek satır açıklama, boş bölüm çizilmez). Satır: md ikon, ad (2 satır), kategori adı ve betaysa amber "Beta", sağda "İncele" hapı; satırın tamamı ürün sayfasını açar, içinde başka bağlantı yoktur. Hover'da satır zemini değişmez ve metin seçilemez; yalnız imleç "İncele"nin üzerindeyken hap amber dolar ve 1.06 büyür. Kıl çizgisi satırlar arasında (ilk sıranın üstünde ve sonda yok). 3/2/1 sütun.
- **Kaydettiklerin (/saved), Son baktıkların (/recent):** yalnız oturum açmış kişiye; girişsiz açılırsa giriş ekranına yönlendirir. Büyük başlık + kısa açıklama; uygulama satırları 3/2/1 sütun. Liste tarayıcıda durur; boşsa ne yapılacağını söyleyen tek cümle. Vitrindeki aynı iki raf yalnız mobilde ve yalnız girişte görünür (masaüstünde kenar çubuğunda). Ürün sayfasındaki "Kaydet" girişsizde de görünür; basınca giriş ekranına, sonra aynı ürüne döner. Girişsiz bakılan ürün Son baktıkların'a yazılmaz.
- **Top listeler (/top):** başlık seçili listenin adıdır. Liste seçimi masaüstünde kenar çubuğundadır; segment sekmeler yalnız mobilde görünür (kısa adlar Yeni/Güncel/Bakılan/Beğeni). En çok beğenilenler beğeni sayısına göre sıralar; beğenisi olmayan ürün listelenmez. Koleksiyonların gözdesi ayrı liste değildir: En çok beğenilenler sayfasında sıranın altında h2 başlıklı bölümdür (aynı kategori süzgeci; eski `?chart=secilen` adresi bu bölüme yönlendirir; vitrinde ayrı rafı yoktur). Kategori seçimi (yalnız aktif kategoriler, birim başlıklarıyla gruplu); seçim adreste kategori koduyla durur. Sıra: numara (ilk üçü amber metin), md ikon, ad, kategori, sıralama ölçütü (tarih, koleksiyon, görüntülenme ya da küçük başparmak + beğeni sayısı), "İncele". Masaüstünde iki sütun, numaralar yukarıdan aşağı akar. **Yeni çıkanlar** numaralı sıra yerine zaman çizelgesiyle çizilir (açıklama "En son yayımlanan ürünler, yayımlandıkları aya göre."; kontroller aynı): ürünler yayın ayına göre gruplu, ay Europe/Istanbul saatine göre, en yeni ay üstte, ay içinde en yeni ürün önce, ürünü olmayan ay çizilmez; solda dikey kıl çizgisi (`--color-hairline`) ve her ay için nokta, en üstteki amber (`--color-accent`), diğerleri `--color-text-muted`; noktanın yanında kalın "<Ay> ayında çıkanlar" (h2, gövde boyu), altında küçük yıl; sağda küçük kartlar (`--color-card`, kıl kenar, `--radius`): sm ikon (kapaksızsa baş harf), tek satır ad (üç nokta) ve kategori, kart ürün sayfasını açar; masaüstünde 3, ortada 2, mobilde 1 sütun, mobilde ay başlığı grubun üstüne geçer, çizgi ve nokta solda kalır. Sınır diğer listelerle aynıdır (20), sayfalama yoktur; yayın tarihi olmayan ürün gösterilmez.
- **İstatistikler (/stats):** kartlar. Başta "Son 6 ayda N ürün yayımlandı" cümlesi ve aylık sütunlar; altında bilgi şeridi (Toplam ürün, Ekip, Kategori, Koleksiyonlarda); en altta kategoriye ve olgunluğa göre yatay çubuklar. Grafikler tek seri, tek amber ton, değerler yazılı; her grafiğin ekran okuyucu için gizli tablo karşılığı vardır. Sayılar açılışta sayar (CSS `@property`), çubuklar sırayla büyür; azaltılmış harekette doğrudan son hal.
- **Yönetim ekranları (İnceleme, Atölye):** aynı kabuk; Program Ekibi girişte `/review`'a düşer ve `/review` altında kenar çubuğu panel menüsüne döner (aynı menü tekerleği): üstte amber çerçeveli "Marketplace'i keşfet" (vitrine ve vitrin menüsüne döner), altında İnceleme (İnceleme kuyruğu, Yorumlar, Eksik bilgiler), Ürünler (Yayındaki ürünler, Geçmiş ürünler), Vitrin (Seçkiler, Koleksiyonlar), Program (Dönemler, Ekipler) grupları. Satırın sağında sayı durur; onay bekleyenlerde (kuyruk, yorumlar) amber sayaç, ötekilerde soluk yazı. Program Ekibi vitrindeyken aynı yerde, vitrin menüsünün üstünde "İnceleme paneline dön" durur. Bu düğmeye basınca amber dolgu basılan noktadan daireyle yayılır (`clip-path`, `--duration-slow`), sayfa gelene kadar kalır, sonra aynı noktaya çekilir ve yeni yazı alttan gelir; azaltılmış harekette yalnız solar. Program Ekibi'nde üst çubuğun sağında düğme yoktur. Mobilde kenar çubuğu olmadığı için bölümler sayfanın üstünde yatay şerittir; sayfa başlığı h1 + kısa açıklama, araç satırı, tablo ya da satır listesi. Gösterişten çok düzen.

## 10. Erişilebilirlik

**Tab ile gezinme kapalı** (ürün sahibi kararı, 18 Aralık 2026): Tab tuşu sitenin tamamında yok sayılır; klavyeyle bağlantılar arasında dolaşılamaz. AA kontrast (amber metin yalnız `--color-accent-text`), 44px dokunma hedefi, görünür odak halkası (`:focus-visible` amber), sheet ve pencerede odak tuzağı + Esc, azaltılmış hareket ve şeffaflık tercihleri.

## 11. Metin

Türkçe, cümle düzeni, kısa. Düğme ne yapacağını söyler ("Ürün ekle", "Koleksiyonu incele"). Hata ne olduğunu ve ne yapılacağını söyler, özür dilemez.

## 12. Kod kuralları

- CSS Modules; global CSS yalnız token ve temel.
- Sunucu bileşeni varsayılan; `"use client"` yalnız etkileşim için.
- Animasyon: CSS (geçiş, `@starting-style`, keyframe) önce; yay, sürükleme, `layoutId` için `motion/react`. İkonlar `lucide-react`.
- Geliştirme önizlemeleri `src/app/dev/*` altında sahte veriyle; üretimde `notFound()`.
