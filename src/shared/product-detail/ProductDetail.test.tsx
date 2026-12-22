import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProductDetail, isHttpsUrl, type ProductDetailData } from "./ProductDetail";

// Bilgi listesi: üstteki özet şerit (aria-hidden) aynı etiketleri tekrarlar, sorgular listeye daraltılır.
const info = () => within(screen.getByRole("region", { name: "Ürün bilgileri" }));

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const base: ProductDetailData = {
  name: "Örnek Ürün",
  summary: "Ürünü tek cümlede anlatan sentetik bir özet metni.",
  description: "<script>alert(1)</script> düz metin olarak görünmeli",
  category: "Web",
  maturity: "beta",
  updatedAt: "2026-11-28T10:00:00Z",
  isArchived: false,
};

describe("ProductDetail", () => {
  it("ürün bilgilerini ve olgunluk etiketini gösterir", () => {
    render(<ProductDetail product={base} />);
    expect(screen.getByRole("heading", { name: "Örnek Ürün" })).toBeInTheDocument();
    expect(info().getByText(/Beta/)).toBeInTheDocument();
    expect(screen.queryByText("Arşiv")).not.toBeInTheDocument();
  });

  // Banner, makalenin doğrudan çocuğu olan tek görseldir (ikon başın içindedir).
  const banner = (container: HTMLElement) => container.querySelector("article > img");

  it("kapak verilince başın üstünde süsleyici banner çizer (T-147)", () => {
    const { container } = render(
      <ProductDetail product={base} cover_url="https://example.test/kapak.jpg" />,
    );
    const img = banner(container);
    expect(img).toHaveAttribute("src", "https://example.test/kapak.jpg");
    expect(img).toHaveAttribute("alt", "");
    expect(img?.nextElementSibling?.tagName).toBe("HEADER");
  });

  it("kapak yoksa banner ve yer tutucu çizmez (T-147)", () => {
    const { container } = render(<ProductDetail product={base} cover_url={null} />);
    expect(banner(container)).toBeNull();
    expect(container.querySelector("article")?.firstElementChild?.tagName).toBe("HEADER");
  });

  it("açıklamadaki HTML'i çalıştırmaz, düz metin gösterir", () => {
    const { container } = render(<ProductDetail product={base} />);
    expect(container.querySelector("script")).toBeNull();
    expect(screen.getByText(/<script>/)).toBeInTheDocument();
  });

  it("arşivlenmiş üründe Arşiv rozeti gösterir", () => {
    render(<ProductDetail product={{ ...base, isArchived: true }} />);
    expect(screen.getByText("Arşiv")).toBeInTheDocument();
  });

  it("isteğe bağlı prop'lar verilmezse ek bölüm ve vurgu çizmez (vitrin görünümü)", () => {
    const { container } = render(<ProductDetail product={base} />);
    // Bilgi kutusunun başlığı her zaman vardır (DESIGN.md · Detay şablonu); ek bölüm başlığı yok.
    expect(screen.getAllByRole("heading").map((h) => h.textContent)).toEqual([
      "Örnek Ürün",
      "Hakkında",
      "Ürün bilgileri",
    ]);
    expect(container.querySelector("[data-field]")).toBeNull();
  });

  it("galeri, video, bağlantı, ekip ve destek e-postası bölümlerini gösterir", () => {
    render(
      <ProductDetail
        product={base}
        images={[
          { id: "img-1", url: "https://depo.ornek.com/imzali-1" },
          { id: "img-2", url: null },
        ]}
        video_url="https://www.youtube.com/watch?v=dQw4w9WgXcQ"
        links={[{ link_type: "live_demo", title: "Canlı Demo", url: "https://ornek.com" }]}
        members={[
          { user_id: "u1", name: "Deneme Kişi", project_role_label: "Geliştirici" },
          { user_id: "u2", name: null, project_role_label: null },
        ]}
        support_email="destek@ornek.com"
      />,
    );

    expect(screen.getAllByRole("img")).toHaveLength(1);
    expect(screen.getByTitle("Örnek Ürün tanıtım videosu")).toHaveAttribute(
      "src",
      "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
    );
    const demo = screen.getByRole("link", { name: "Canlı Demo" });
    expect(demo).toHaveAttribute("rel", "noopener noreferrer");
    expect(demo).toHaveAttribute("target", "_blank");
    expect(screen.getByRole("button", { name: /adresini kopyala/ })).toBeInTheDocument();
    expect(screen.getByText("Deneme Kişi")).toBeInTheDocument();
    expect(screen.getByText("Ekip üyesi")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "destek@ornek.com" })).toHaveAttribute(
      "href",
      "mailto:destek@ornek.com",
    );
  });

  it("bağlantıyı tür etiketiyle buton olarak çizer, başlığı altında gösterir (AC-3.2.1-01, AC-1.2.2-05)", () => {
    render(
      <ProductDetail
        product={base}
        links={[
          {
            link_type: "live_demo",
            label: "Canlı Demo",
            title: "Uygulamayı dene",
            url: "https://ornek.com",
          },
          { link_type: "docs", title: "Belgeler", url: "https://ornek.com/belge" },
        ]}
      />,
    );

    // Butonda tür etiketi; başlık altta her zaman görünür, ekran okuyucu ikisini birlikte okur.
    const demo = screen.getByRole("link", { name: "Canlı Demo – Uygulamayı dene" });
    expect(demo).toHaveTextContent(/^Canlı Demo$/);
    expect(demo).toHaveAttribute("target", "_blank");
    expect(screen.getByText("Uygulamayı dene")).toBeVisible();
    // Etiket verilmezse başlık yazar, açıklama tekrarlanmaz.
    expect(screen.getByRole("link", { name: "Belgeler" })).not.toHaveAttribute("aria-label");
    expect(screen.getAllByText("Belgeler")).toHaveLength(1);
  });

  it("Vimeo videosunu sayfa içinde oynatır (T-157)", () => {
    render(<ProductDetail product={base} video_url="https://vimeo.com/123456" />);
    expect(screen.getByTitle("Örnek Ürün tanıtım videosu")).toHaveAttribute(
      "src",
      "https://player.vimeo.com/video/123456?dnt=1",
    );
  });

  it("Loom videosunu sayfa içinde oynatır (AC-3.2.1-02)", () => {
    render(
      <ProductDetail product={base} video_url="https://www.loom.com/share/0123456789abcdef" />,
    );
    expect(screen.getByTitle("Örnek Ürün tanıtım videosu")).toHaveAttribute(
      "src",
      "https://www.loom.com/embed/0123456789abcdef",
    );
  });

  it("YouTube/Loom kuralına uymayan videoyu ve boş e-postayı çizmez (AC-3.2.1-04)", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        video_url="https://www.dailymotion.com/video/x7tgad0"
        support_email="   "
      />,
    );
    expect(screen.queryByText("Tanıtım videosu")).not.toBeInTheDocument();
    expect(screen.queryByText("Destek")).not.toBeInTheDocument();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("kimliği olmayan ekip üyesini rolüyle gösterir (vitrin, AC-3.2.1-03)", () => {
    render(
      <ProductDetail
        product={base}
        members={[
          { name: null, project_role_label: "Frontend" },
          { name: null, project_role_label: null },
        ]}
      />,
    );
    expect(screen.getAllByText("Ekip üyesi")).toHaveLength(2);
    expect(screen.getByText("Frontend")).toBeInTheDocument();
  });

  it("profil bağlantısı verilen üyenin adını profile bağlar, verilmeyende düz metin bırakır (AC-3.2.1-03)", () => {
    render(
      <ProductDetail
        product={base}
        members={[
          {
            user_id: "u1",
            name: "Deneme Kişi",
            project_role_label: "Tasarım",
            profile_href: "/participants/u1",
          },
          { user_id: "u2", name: "Örnek Üye", project_role_label: "Backend" },
          { name: null, project_role_label: "Frontend", profile_href: "/participants/u3" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Deneme Kişi" })).toHaveAttribute(
      "href",
      "/participants/u1",
    );
    expect(screen.queryByRole("link", { name: "Örnek Üye" })).not.toBeInTheDocument();
    expect(screen.getByText("Örnek Üye")).toBeInTheDocument();
    // Adı olmayan üye bağlantıya dönüşmez: "Ekip üyesi" kimseyi işaret etmez.
    expect(screen.queryByRole("link", { name: "Ekip üyesi" })).not.toBeInTheDocument();
  });

  it("profili açık üyede fotoğraf ve önizleme satırı; kapalı üye 'Ekip üyesi · rol' kalır (AC-7.1.4-01)", () => {
    render(
      <ProductDetail
        product={base}
        members={[
          {
            user_id: "u1",
            name: "Deneme Kişi",
            project_role_label: "Tasarım",
            profile_href: "/participants/u1",
            photo_url: "https://example.invalid/u1.jpg",
            headline: "Sentetik başlık",
          },
          { name: null, project_role_label: "Backend" },
          {
            name: null,
            project_role_label: "Frontend",
            profile_href: "/participants/u3",
            photo_url: "https://example.invalid/u3.jpg",
          },
        ]}
      />,
    );
    const linked = screen.getByRole("link", { name: "Deneme Kişi" }).closest("li") as HTMLElement;
    expect(linked.querySelector("img")).toHaveAttribute("src", "https://example.invalid/u1.jpg");
    // Önizleme kartı yalnız etkileşimle açılır; başlangıçta çizilmez.
    expect(screen.queryByTestId("member-preview")).not.toBeInTheDocument();

    const [closed, nameless] = screen
      .getAllByText("Ekip üyesi")
      .map((el) => el.closest("li") as HTMLElement);
    expect(closed).toHaveTextContent("Backend");
    expect(closed.querySelector("img")).toBeNull();
    expect(closed.querySelector("a")).toBeNull();
    // Bağlantısı verilse de adı olmayan üyede fotoğraf ve bağlantı çizilmez.
    expect(nameless).toHaveTextContent("Frontend");
    expect(nameless.querySelector("img")).toBeNull();
    expect(nameless.querySelector("a")).toBeNull();
  });

  it("kimliği bilinen adlı üyede robot, adsız ya da kimliksiz üyede değil (T-197)", () => {
    render(
      <ProductDetail
        product={base}
        members={[
          { user_id: "u1", name: "Deneme Kişi", project_role_label: null },
          { user_id: "u2", name: null, project_role_label: null },
          { name: "Örnek Üye", project_role_label: null },
        ]}
      />,
    );
    const robotOf = (name: string) =>
      screen.getByText(name).closest("li")?.querySelector('svg[viewBox="0 0 100 100"]');
    expect(robotOf("Deneme Kişi")).toBeInTheDocument();
    expect(robotOf("Ekip üyesi")).not.toBeInTheDocument();
    expect(robotOf("Örnek Üye")).not.toBeInTheDocument();
    expect(screen.getByText("ÖÜ")).toBeInTheDocument();
  });

  it("platform ve partner verilince satırlarını gösterir, verilmezse çizmez", () => {
    const { rerender } = render(
      <ProductDetail product={base} platform_label="Web" partner_name="Örnek Partner" />,
    );
    // Bilgi kutusu tanım listesidir: etiket <dt>, değer <dd> (DESIGN.md · Bilgi kutusu).
    expect(info().getByText("Platform").nextElementSibling).toHaveTextContent("Web");
    expect(info().getByText("Partner").nextElementSibling).toHaveTextContent("Örnek Partner");

    rerender(<ProductDetail product={base} platform_label={null} partner_name={null} />);
    expect(screen.queryByText("Platform")).not.toBeInTheDocument();
    expect(screen.queryByText("Partner")).not.toBeInTheDocument();
  });

  it("platform ve partner verilince vurgulanabilir", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        platform_labels={["Web", "Mobil"]}
        partner_name="Örnek Partner"
        highlightedFields={["platforms", "partner_id"]}
      />,
    );
    const highlighted = [...container.querySelectorAll('[data-highlighted="true"]')].map((el) =>
      el.getAttribute("data-field"),
    );
    expect(highlighted).toEqual(["platforms", "partner_id"]);
    expect(info().getByText("Platform").nextElementSibling).toHaveTextContent("Web · Mobil");
  });

  it("kaynak verilince satırını gösterir ve vurgulanabilir; verilmezse çizmez (AC-2.2.1-03)", () => {
    const { container, rerender } = render(
      <ProductDetail product={base} source_label="Program" highlightedFields={["source"]} />,
    );
    expect(screen.getByText("Kaynak").nextElementSibling).toHaveTextContent("Program");
    expect(
      container.querySelector('[data-field="source"][data-highlighted="true"]'),
    ).not.toBeNull();

    rerender(<ProductDetail product={base} source_label={null} highlightedFields={["source"]} />);
    expect(screen.queryByText("Kaynak")).not.toBeInTheDocument();
    expect(screen.queryByText("Değişti")).not.toBeInTheDocument();
  });

  it("sprint verilince satırını gösterir ve vurgulanabilir; verilmezse çizmez (AC-2.2.1-03)", () => {
    const { container, rerender } = render(
      <ProductDetail product={base} sprint_name="Sprint 4" highlightedFields={["sprint_id"]} />,
    );
    expect(screen.getByText("Sprint").nextElementSibling).toHaveTextContent("Sprint 4");
    expect(
      container.querySelector('[data-field="sprint_id"][data-highlighted="true"]'),
    ).not.toBeNull();

    rerender(<ProductDetail product={base} sprint_name={null} highlightedFields={["sprint_id"]} />);
    expect(screen.queryByText("Sprint")).not.toBeInTheDocument();
    expect(screen.queryByText("Değişti")).not.toBeInTheDocument();
  });

  it("galeri görsellerini büyütme düğmesiyle ve verilen sırayla gösterir", () => {
    render(
      <ProductDetail
        product={base}
        images={[
          { id: "b", url: "https://depo.ornek.com/2" },
          { id: "a", url: "https://depo.ornek.com/1" },
        ]}
      />,
    );
    const buttons = screen.getAllByRole("button", { name: /büyüt/ });
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Örnek Ürün görseli 1, büyüt",
      "Örnek Ürün görseli 2, büyüt",
    ]);
    expect(screen.getAllByRole("img")[0]).toHaveAttribute("src", "https://depo.ornek.com/2");
  });

  it("bağlantı ve videoda yalnızca https: adresleri çizer (B-15)", () => {
    render(
      <ProductDetail
        product={base}
        video_url="javascript:alert(1)"
        links={[
          { link_type: "live_demo", title: "Betik", url: "javascript:alert(1)" },
          { link_type: "docs", title: "Veri", url: "data:text/html,<b>x</b>" },
          { link_type: "app_store", title: "Göreli", url: "/yerel" },
          { link_type: "source_code", title: "Kod", url: "http://ornek.com/kod" },
          { link_type: "play_store", title: "Mağaza", url: "https://ornek.com/magaza" },
        ]}
      />,
    );

    expect(screen.queryByText("Tanıtım videosu")).not.toBeInTheDocument();
    expect(screen.queryByText("Betik")).not.toBeInTheDocument();
    expect(screen.queryByText("Veri")).not.toBeInTheDocument();
    expect(screen.queryByText("Göreli")).not.toBeInTheDocument();
    expect(screen.queryByText("Kod")).not.toBeInTheDocument();
    expect(screen.getAllByRole("link")).toHaveLength(1);
    expect(screen.getByRole("link", { name: "Mağaza" })).toBeInTheDocument();
  });

  it("http: video ve bağlantıları çizmez (B-15)", () => {
    render(
      <ProductDetail
        product={base}
        video_url="http://www.youtube.com/watch?v=ornek"
        links={[{ link_type: "live_demo", title: "Düz HTTP", url: "http://ornek.com" }]}
      />,
    );

    expect(screen.queryByText("Tanıtım videosu")).not.toBeInTheDocument();
    expect(screen.queryByText("Bağlantılar")).not.toBeInTheDocument();
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("isHttpsUrl yalnızca https: kabul eder", () => {
    expect(isHttpsUrl("https://ornek.com")).toBe(true);
    expect(isHttpsUrl("HTTPS://ornek.com")).toBe(true);
    expect(isHttpsUrl("http://ornek.com")).toBe(false);
    expect(isHttpsUrl("JavaScript:alert(1)")).toBe(false);
    expect(isHttpsUrl("mailto:a@ornek.com")).toBe(false);
    expect(isHttpsUrl("ftp://ornek.com")).toBe(false);
    expect(isHttpsUrl("ornek.com")).toBe(false);
  });

  it("teknoloji etiketlerini verilen sırayla rozet olarak gösterir (AC-3.1.1-02)", () => {
    render(<ProductDetail product={base} technology_labels={["PostgreSQL", "React"]} />);
    const list = screen.getByRole("list", { name: "Teknolojiler" });
    const items = [...list.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual(["PostgreSQL", "React"]);
  });

  it("teknoloji etiketi verilmezse ya da boşsa bölümü çizmez", () => {
    const { rerender } = render(<ProductDetail product={base} />);
    expect(screen.queryByText("Teknolojiler")).not.toBeInTheDocument();
    rerender(<ProductDetail product={base} technology_labels={[]} />);
    expect(screen.queryByText("Teknolojiler")).not.toBeInTheDocument();
  });

  it("highlightedFields'taki gösterilen alanları vurgular, gösterilmeyenleri yok sayar", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        links={[{ link_type: "docs", title: "Belgeler", url: "https://ornek.com/belge" }]}
        members={[{ user_id: "u1", name: "Deneme Kişi", project_role_label: null }]}
        support_email="destek@ornek.com"
        highlightedFields={["name", "links", "members", "platforms", "technologies", "images"]}
      />,
    );

    const highlighted = [...container.querySelectorAll('[data-highlighted="true"]')].map((el) =>
      el.getAttribute("data-field"),
    );
    // images: galeri verilmediği için bölüm yok; platform/technologies: etiketleri verilmedi.
    expect(highlighted).toEqual(["name", "links", "members"]);
    expect(screen.getAllByText("Değişti")).toHaveLength(3);
    expect(container.querySelector('[data-field="support_email"]')).not.toHaveAttribute(
      "data-highlighted",
    );
  });

  it("dönemi ürün adının altında 'Dönem: <ad>' olarak, filtre bağlantısıyla gösterir (AC-6.3.3-01/02)", () => {
    render(<ProductDetail product={base} period={{ name: "2026 Güz", href: "/?period=d1" }} />);

    expect(screen.getByText(/Dönem:/)).toHaveTextContent("Dönem: 2026 Güz");
    expect(
      screen.getByRole("link", { name: "2026 Güz dönemindeki ürünleri listele" }),
    ).toHaveAttribute("href", "/?period=d1");
  });

  it("adres verilmezse dönem adı düz metindir", () => {
    render(<ProductDetail product={base} period={{ name: "2026 Güz" }} />);

    expect(screen.getByText(/Dönem:/)).toHaveTextContent("Dönem: 2026 Güz");
    expect(screen.queryByRole("link", { name: /dönemindeki/ })).not.toBeInTheDocument();
  });

  it("dönemsiz üründe dönem satırı hiç çizilmez (AC-6.3.3-02)", () => {
    render(<ProductDetail product={base} period={null} />);
    expect(screen.queryByText(/Dönem:/)).not.toBeInTheDocument();
  });

  it("beğeni verilirse bilgi şeridinde Güncelleme'den önce 'Beğeni / N / kişi beğendi' hücresi çizer (T-152)", () => {
    render(<ProductDetail product={base} likes={5} />);
    const label = screen.getByText("Beğeni");
    const cell = label.closest("li");
    expect(cell).toHaveTextContent("Beğeni5kişi beğendi");
    expect(cell?.nextElementSibling).toHaveTextContent(/Güncelleme/);
  });

  it("beğeni verilmezse ya da null ise hücre çizilmez (inceleme önizlemesi)", () => {
    const { rerender } = render(<ProductDetail product={base} />);
    expect(screen.queryByText("kişi beğendi")).not.toBeInTheDocument();
    rerender(<ProductDetail product={base} likes={null} />);
    expect(screen.queryByText("kişi beğendi")).not.toBeInTheDocument();
  });

  it("Geliştiren ekip yorumların hemen üstünde, ekip adı bağlantılı ve üyelerle çizilir", () => {
    render(
      <ProductDetail
        product={base}
        team={{ name: "Squad 03", href: "/teams/squad-03" }}
        members={[{ name: "Ada Deneme", project_role_label: "Frontend" }]}
        comments={<section data-testid="comments" />}
      />,
    );
    const section = screen.getByRole("heading", { name: "Geliştiren ekip" }).closest("section");
    expect(section?.nextElementSibling).toBe(screen.getByTestId("comments"));
    expect(within(section!).getByRole("link", { name: "Squad 03" })).toHaveAttribute(
      "href",
      "/teams/squad-03",
    );
    expect(within(section!).getByText("Ada Deneme")).toBeInTheDocument();
  });

  it("üye yokken de ekip adı verilirse Geliştiren ekip bölümü çizilir; ikisi de yoksa çizilmez", () => {
    const { rerender } = render(<ProductDetail product={base} team={{ name: "Squad 03" }} />);
    expect(screen.getByRole("heading", { name: "Geliştiren ekip" })).toBeInTheDocument();
    expect(screen.getByText("Squad 03").tagName).toBe("P");
    rerender(<ProductDetail product={base} />);
    expect(screen.queryByRole("heading", { name: "Geliştiren ekip" })).toBeNull();
  });

  it("bilgi şeridi başın altında değil, Yorumlar ve Ürün bilgileri'nin üstündedir", () => {
    const { container } = render(
      <ProductDetail
        product={base}
        members={[{ name: "Ada Deneme", project_role_label: "Frontend" }]}
        comments={<section aria-label="Yorumlar" />}
      />,
    );
    const facts = container.querySelector('ul[aria-hidden="true"]');
    expect(container.querySelector("header")?.nextElementSibling).not.toBe(facts);
    // Bilgi şeridinden sonra Geliştiren ekip, onun hemen ardından Yorumlar gelir.
    const team = screen.getByRole("heading", { name: "Geliştiren ekip" }).closest("section");
    expect(facts?.nextElementSibling).toBe(team);
    expect(team?.nextElementSibling).toBe(screen.getByRole("region", { name: "Yorumlar" }));
    expect(screen.getByRole("region", { name: "Yorumlar" }).nextElementSibling).toBe(
      screen.getByRole("region", { name: "Ürün bilgileri" }),
    );
  });
});
