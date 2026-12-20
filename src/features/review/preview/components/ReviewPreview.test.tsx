import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { ReviewPreviewData } from "../types";
import { ReviewPreview } from "./ReviewPreview";

// jsdom'da modalın açık/kapalı durumunu open özniteliğiyle taklit et.
beforeAll(() => {
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
});

/** Onay penceresini açar; pencerenin ürün adını gösterdiğini doğrular ve onaylar. */
async function confirm_approval(user: ReturnType<typeof userEvent.setup>, product_name: string) {
  await user.click(screen.getByRole("button", { name: "Onayla ve yayımla" }));
  const dialog = screen.getByRole("dialog");
  expect(dialog).toHaveTextContent(`“${product_name}”`);
  await user.click(within(dialog).getByRole("button", { name: "Onayla ve yayımla" }));
}

// Karar action'ları (review/decision) sunucu kodudur; burada yalnızca hangi action'ın hangi kimlik
// ve sürümle bağlandığı denetlenir. Davranış testleri DecisionPanel.test.tsx'te.
const decision = vi.hoisted(() => ({
  publish_product: vi.fn(async () => ({})),
  approve_product_revision: vi.fn(async () => ({})),
  reject_product: vi.fn(async () => ({})),
  reject_product_revision: vi.fn(async () => ({})),
}));
vi.mock("../../decision/actions", () => decision);
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));

// Sentetik veri (repo public, gerçek kişi/ürün verisi kullanılmaz).
const base: ReviewPreviewData = {
  product: {
    id: "00000000-0000-4000-8000-000000000001",
    slug: "ornek-urun",
    name: "Örnek Ürün",
    status: "pending_review",
    maturity: "beta",
    updated_at: "2026-12-05T10:00:00Z",
  },
  content: {
    name: "Örnek Ürün",
    summary: "Kısa özet",
    description: "Uzun açıklama",
    category: "Web",
    support_email: "destek@ornek.com",
    video_url: null,
    platform_labels: ["Web"],
    partner_name: null,
    source_label: "Program",
    sprint_name: null,
    technology_labels: ["React", "PostgreSQL"],
  },
  changed_fields: [],
  checklist: [
    { id: "name", label: "Ad", state: "done", message: null },
    { id: "cover", label: "Kapak görseli", state: "missing", message: "Kapak görseli yok." },
  ],
  state: { kind: "submission", actionable: true, notice: null },
  revision: null,
  has_partner: false,
  images: [
    { id: "img-1", kind: "cover", position: 1, url: "https://signed.example/cover.webp" },
    { id: "img-2", kind: "gallery", position: 1, url: null },
  ],
  links: [
    {
      link_type: "live_demo",
      label: "Canlı demo",
      title: "Demoyu aç",
      url: "https://ornek.com",
      check_status: "failed",
      checked_at: "2026-12-05T09:00:00Z",
    },
    {
      link_type: "app_store",
      label: "App Store",
      title: "App Store'da aç",
      url: "https://apps.apple.com/app/id1",
      check_status: null,
      checked_at: null,
    },
  ],
};

const pendingRevision: ReviewPreviewData = {
  ...base,
  product: { ...base.product, status: "published" },
  content: { ...base.content, summary: "Yeni özet" },
  changed_fields: ["summary"],
  state: { kind: "revision", actionable: true, notice: null },
  revision: {
    id: "rev-1",
    status: "pending",
    submitted_at: "2026-12-06T08:00:00Z",
    updated_at: "2026-12-06T08:00:00.123456+00:00",
  },
};

const cardSection = () => screen.getByRole("region", { name: "Vitrin kartı" });
const detailSection = () => screen.getByRole("region", { name: "Ziyaretçinin göreceği sayfa" });

const NOT_ON_PAGE_NOTE = "Bazı değişen alanlar ürün sayfasında görünmüyor.";
const panel = () => screen.getByRole("complementary", { name: "İnceleme kontrolleri" });
// İnceleme bildirimi (ReviewActions) başlık alanındadır. Sorgu oraya daraltılır: ürün sayfasındaki
// diğer role="status" öğeleri (ör. destek e-postası kopyalama sonucu) bildirimle karışmaz.
// İlk banner önizlemenin başıdır; ürün sayfası önizlemesinin kendi başı da banner sayılır.
const header = () => screen.getAllByRole("banner")[0];

describe("ReviewPreview", () => {
  it("kuyruğa dönüş linki ve incelemedeki başvuruda etkin onay/ret butonları (T-020/T-021) gösterir", () => {
    render(<ReviewPreview preview={base} />);
    expect(screen.getByRole("link", { name: /İnceleme kuyruğuna dön/ })).toHaveAttribute(
      "href",
      "/review",
    );
    expect(screen.getByRole("button", { name: "Onayla ve yayımla" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Geri çevir" })).toBeEnabled();
    expect(within(header()).queryByRole("status")).not.toBeInTheDocument();
  });

  it("başlıkta ürün adı ve başvuru türü görünür", () => {
    render(<ReviewPreview preview={base} />);
    expect(
      screen.getByRole("heading", { level: 1, name: "İnceleme önizlemesi: Örnek Ürün" }),
    ).toBeInTheDocument();
    expect(screen.getByText(/İlk yayın başvurusu · İnceleme Bekliyor/)).toBeInTheDocument();
  });

  it("vitrin kartı ortak ProductCard ile, bağlantısız çizilir", () => {
    render(<ReviewPreview preview={base} />);
    const card = cardSection();
    expect(within(card).getByRole("heading", { level: 3, name: "Örnek Ürün" })).toBeInTheDocument();
    expect(within(card).getByText("Kısa özet")).toBeInTheDocument();
    expect(within(card).getByText("Beta")).toBeInTheDocument();
    expect(within(card).queryByRole("link")).toBeNull();
  });

  it("ürün sayfası ortak ProductDetail ile; bağlantı ve destek e-postası verilir, ekip verilmez", () => {
    render(<ReviewPreview preview={base} />);
    const detail = detailSection();
    expect(
      within(detail).getByRole("heading", { level: 1, name: "Örnek Ürün" }),
    ).toBeInTheDocument();
    expect(within(detail).getByText("Uzun açıklama")).toBeInTheDocument();
    expect(within(detail).getByRole("link", { name: "Canlı demo – Demoyu aç" })).toHaveAttribute(
      "href",
      "https://ornek.com",
    );
    expect(within(detail).getByRole("link", { name: "destek@ornek.com" })).toHaveAttribute(
      "href",
      "mailto:destek@ornek.com",
    );
    // İmzalı URL'si olan görsel çizilir, `null` olan çizilmez.
    expect(within(detail).getByRole("heading", { name: "Görseller" })).toBeInTheDocument();
    expect(within(detail).getAllByRole("img")).toHaveLength(1);
    expect(within(detail).getByRole("img")).toHaveAttribute(
      "src",
      "https://signed.example/cover.webp",
    );
    expect(within(detail).queryByRole("heading", { name: "Geliştiren ekip" })).toBeNull();
    expect(within(detail).queryByText("Değişti")).toBeNull();
  });

  it("bağlantı butonunda vitrindeki gibi tür adı yazar, ekibin başlığı açıklama olur", () => {
    render(<ReviewPreview preview={base} />);
    const detail = detailSection();
    const demo = within(detail).getByRole("link", { name: "Canlı demo – Demoyu aç" });
    expect(demo).toHaveTextContent(/^Canlı demo$/);
    expect(within(detail).getByText("Demoyu aç")).toHaveAttribute("aria-hidden", "true");
    expect(
      within(detail).getByRole("link", { name: "App Store – App Store'da aç" }),
    ).toHaveTextContent(/^App Store$/);
  });

  it("sözlük etiketi yoksa buton başlığı, kontrol paneli tür kodunu gösterir", () => {
    const links = base.links.map((link) =>
      link.link_type === "live_demo" ? { ...link, label: undefined } : link,
    );
    render(<ReviewPreview preview={{ ...base, links }} />);

    const demo = within(detailSection()).getByRole("link", { name: "Demoyu aç" });
    expect(demo).toHaveTextContent(/^Demoyu aç$/);
    expect(within(panel()).getByText(/live_demo: Erişilemedi/)).toBeInTheDocument();
  });

  it("revizyonda değişen alan ürün sayfasında 'Değişti' rozetiyle işaretlenir", () => {
    const { container } = render(<ReviewPreview preview={pendingRevision} />);
    expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(1);
    expect(
      container.querySelector('[data-field="summary"][data-highlighted="true"]'),
    ).toHaveTextContent("Yeni özet");
    expect(
      within(panel()).getByText(
        "1 alan değişti. Sayfada gösterilen alanlar 'Değişti' rozetiyle işaretli.",
      ),
    ).toBeInTheDocument();
    // Yalnızca sayfada gösterilen alan değişti: not yok.
    expect(within(panel()).queryByText(NOT_ON_PAGE_NOTE)).toBeNull();
  });

  it("yan panelde kontrol listesi: durum ve mesaj, düzenleme bağlantısı yok", () => {
    render(<ReviewPreview preview={base} />);
    const list = within(panel()).getByRole("list", { name: "Kontrol listesi" });
    expect(
      within(list)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Ad: Tamam", "Kapak görseli: Eksik · Kapak görseli yok."]);
    expect(within(list).queryByRole("link")).toBeNull();
    expect(within(panel()).queryByText(/henüz denetlenmiyor/)).toBeNull();
  });

  it("değişen alanların adları shared FIELD_LABELS ile listelenir", () => {
    render(
      <ReviewPreview
        preview={{ ...pendingRevision, changed_fields: ["summary", "video_url", "technologies"] }}
      />,
    );
    const names = within(panel()).getByRole("list", { name: "Değişen alan adları" });
    expect(
      within(names)
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["Özet", "Tanıtım videosu", "Teknoloji etiketleri"]);
  });

  it("platform, kaynak, teknoloji etiketleri ve partner adı ürün sayfasında çizilir (AC-2.2.1-03)", () => {
    render(
      <ReviewPreview
        preview={{ ...base, content: { ...base.content, partner_name: "Örnek Partner" } }}
      />,
    );
    // Bilgi kutusu tanım listesidir; kategori de "Web" olduğu için platform satırına bakılır.
    // "Platform" bilgi şeridinde de yazar; tanım satırı (<dt>) seçilir.
    const platformTerm = within(detailSection())
      .getAllByText("Platform")
      .find((el) => el.tagName === "DT");
    expect(platformTerm?.nextElementSibling).toHaveTextContent("Web");
    expect(within(detailSection()).getByText("Program")).toBeInTheDocument();
    expect(within(detailSection()).getByText("Örnek Partner")).toBeInTheDocument();
    expect(
      within(within(detailSection()).getByRole("list", { name: "Teknolojiler" }))
        .getAllByRole("listitem")
        .map((li) => li.textContent),
    ).toEqual(["React", "PostgreSQL"]);
  });

  it("etiketi olan kaynak ve teknoloji değişikliği rozet alır, not çıkmaz", () => {
    const { container } = render(
      <ReviewPreview
        preview={{ ...pendingRevision, changed_fields: ["source", "technologies"] }}
      />,
    );
    expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(2);
    expect(
      container.querySelector('[data-field="source"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-field="technologies"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(within(panel()).queryByText(NOT_ON_PAGE_NOTE)).toBeNull();
  });

  it("kaynak ya da teknolojiler boşaltıldıysa (etiket yok) değişiklik sayfada görünmez, not çıkar", () => {
    const cases = [
      { field: "source" as const, content: { source_label: null } },
      { field: "technologies" as const, content: { technology_labels: [] } },
    ];
    for (const { field, content } of cases) {
      const { unmount } = render(
        <ReviewPreview
          preview={{
            ...pendingRevision,
            content: { ...pendingRevision.content, ...content },
            changed_fields: ["summary", field],
          }}
        />,
      );
      expect(
        within(panel()).getByText(
          "2 alan değişti. Sayfada gösterilen alanlar 'Değişti' rozetiyle işaretli.",
        ),
      ).toBeInTheDocument();
      expect(within(panel()).getByText(NOT_ON_PAGE_NOTE)).toBeInTheDocument();
      // Rozet yalnızca sayfada gösterilen alanda.
      expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(1);
      unmount();
    }
  });

  it("etiketi olan platform ve partner değişikliği rozet alır, not çıkmaz", () => {
    const { container } = render(
      <ReviewPreview
        preview={{
          ...pendingRevision,
          content: { ...pendingRevision.content, partner_name: "Örnek Partner" },
          changed_fields: ["platforms", "partner_id"],
        }}
      />,
    );
    expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(2);
    expect(
      container.querySelector('[data-field="platforms"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(
      container.querySelector('[data-field="partner_id"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(within(panel()).queryByText(NOT_ON_PAGE_NOTE)).toBeNull();
  });

  it("partner kaldırıldıysa ya da platform etiketi okunamadıysa değişiklik sayfada görünmez, not çıkar", () => {
    const cases = [
      { changed: "partner_id" as const, content: { partner_name: null } },
      { changed: "platforms" as const, content: { platform_labels: [] } },
      { changed: "sprint_id" as const, content: { sprint_name: null } },
    ];
    for (const { changed, content } of cases) {
      const { unmount } = render(
        <ReviewPreview
          preview={{
            ...pendingRevision,
            content: { ...pendingRevision.content, ...content },
            changed_fields: [changed],
          }}
        />,
      );
      expect(within(detailSection()).queryByText("Değişti")).toBeNull();
      expect(within(panel()).getByText(NOT_ON_PAGE_NOTE)).toBeInTheDocument();
      unmount();
    }
  });

  it("sprint adı verilince ürün sayfasında görünür ve revizyonda rozet alır (AC-2.2.1-03)", () => {
    const { container } = render(
      <ReviewPreview
        preview={{
          ...pendingRevision,
          content: { ...pendingRevision.content, sprint_name: "Sprint 4" },
          changed_fields: ["sprint_id"],
        }}
      />,
    );
    expect(within(detailSection()).getByText("Sprint").nextElementSibling).toHaveTextContent(
      "Sprint 4",
    );
    expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(1);
    expect(
      container.querySelector('[data-field="sprint_id"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(within(panel()).queryByText(NOT_ON_PAGE_NOTE)).toBeNull();
  });

  it("görsel listesi kısmen görünüyorsa rozeti korur ve eksik görseli bildirir", () => {
    const { container } = render(
      <ReviewPreview preview={{ ...pendingRevision, changed_fields: ["images"] }} />,
    );
    expect(within(detailSection()).getAllByText("Değişti")).toHaveLength(1);
    expect(
      container.querySelector('[data-field="images"][data-highlighted="true"]'),
    ).not.toBeNull();
    expect(within(panel()).getByRole("list", { name: "Değişen alan adları" })).toHaveTextContent(
      "Görseller",
    );
    expect(within(panel()).queryByText(NOT_ON_PAGE_NOTE)).toBeNull();
    expect(
      within(panel()).getByText("Önerilen görsellerin bir kısmı önizlemede gösterilemiyor."),
    ).toBeInTheDocument();
  });

  it("değişen görsellerin hiçbiri çizilemezse rozet görünmez, yan panelde not çıkar", () => {
    const { container } = render(
      <ReviewPreview
        preview={{
          ...pendingRevision,
          changed_fields: ["images"],
          images: pendingRevision.images.map((image) => ({ ...image, url: null })),
        }}
      />,
    );
    expect(container.querySelector('[data-field="images"]')).toBeNull();
    expect(within(detailSection()).queryByText("Değişti")).toBeNull();
    expect(within(panel()).getByText(NOT_ON_PAGE_NOTE)).toBeInTheDocument();
  });

  it("yan panelde kayıtlı bağlantı kontrolü sonucu görünür; kontrol yeniden çalışmaz", () => {
    render(<ReviewPreview preview={base} />);
    expect(within(panel()).getByText(/Canlı demo: Erişilemedi/)).toBeInTheDocument();
    expect(within(panel()).getByText(/App Store: Kontrol edilmedi/)).toBeInTheDocument();
    expect(within(panel()).queryByRole("button")).not.toBeInTheDocument();
  });

  it("değişen alanlar bölümü yalnızca incelemedeki revizyonda görünür", () => {
    const { rerender } = render(<ReviewPreview preview={base} />);
    expect(within(panel()).queryByRole("heading", { name: "Değişen alanlar" })).toBeNull();

    rerender(<ReviewPreview preview={pendingRevision} />);
    expect(within(panel()).getByRole("heading", { name: "Değişen alanlar" })).toBeInTheDocument();
    expect(screen.getByText(/Yayındaki ürünün güncellemesi/)).toBeInTheDocument();

    rerender(<ReviewPreview preview={{ ...pendingRevision, changed_fields: [] }} />);
    expect(
      within(panel()).getByText("Yayındaki sürüme göre değişen alan yok."),
    ).toBeInTheDocument();

    rerender(
      <ReviewPreview
        preview={{
          ...pendingRevision,
          changed_fields: [],
          state: { kind: "revision", actionable: false, notice: "Geri çekildi." },
        }}
      />,
    );
    expect(within(panel()).queryByRole("heading", { name: "Değişen alanlar" })).toBeNull();
  });

  it("geri çekilmiş başvuruda bilgilendirme gösterir, butonlar pasif", () => {
    render(
      <ReviewPreview
        preview={{
          ...base,
          state: { kind: "submission", actionable: false, notice: "Başvuru geri çekildi." },
        }}
      />,
    );
    expect(within(header()).getByRole("status")).toHaveTextContent("Başvuru geri çekildi.");
    expect(screen.getByRole("button", { name: "Onayla ve yayımla" })).toBeDisabled();
  });

  it("ilk başvuruda publish_product ürün kimliği ve ürün sürümüyle çağrılır", async () => {
    const user = userEvent.setup();
    render(<ReviewPreview preview={base} />);
    await confirm_approval(user, "Örnek Ürün");
    expect(decision.publish_product).toHaveBeenCalledWith(
      base.product.id,
      base.product.updated_at,
      {},
      false,
    );
    expect(decision.approve_product_revision).not.toHaveBeenCalled();
  });

  it("bekleyen revizyonda approve_product_revision revizyon kimliği ve revizyon sürümüyle çağrılır", async () => {
    const user = userEvent.setup();
    render(<ReviewPreview preview={pendingRevision} />);
    await confirm_approval(user, "Örnek Ürün");
    expect(decision.approve_product_revision).toHaveBeenCalledWith(
      "rev-1",
      "2026-12-06T08:00:00.123456+00:00",
      {},
      false,
    );
  });

  it("revizyon retinde reject_product_revision revizyon kimliği ve sürümüyle çağrılır", async () => {
    const user = userEvent.setup();
    render(<ReviewPreview preview={pendingRevision} />);
    await user.click(screen.getByRole("button", { name: "Geri çevir" }));
    await user.type(
      screen.getByRole("textbox", { name: "Gerekçe" }),
      "Özet alanı eksik ve kısa kalmış.",
    );
    await user.click(screen.getByRole("button", { name: "Geri çevirmeyi gönder" }));
    expect(decision.reject_product_revision).toHaveBeenCalledWith(
      "rev-1",
      "2026-12-06T08:00:00.123456+00:00",
      {},
      { reason: "Özet alanı eksik ve kısa kalmış.", rejected_fields: null },
    );
    expect(decision.reject_product).not.toHaveBeenCalled();
  });
});
