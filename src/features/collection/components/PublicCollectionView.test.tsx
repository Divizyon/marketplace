import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { push, list_other_collections } = vi.hoisted(() => ({
  push: vi.fn(),
  list_other_collections: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("../public-queries", () => ({ list_other_collections }));

import { EMPTY_COLLECTION_QUERY } from "../public-filters";
import type { PublicCollection, PublicCollectionPage } from "../public-types";
import { OtherCollections } from "./CollectionNotFound";
import theme from "./CollectionTheme.module.css";
import { PublicCollectionView } from "./PublicCollectionView";

const COLLECTION: PublicCollection = {
  id: "c1",
  slug: "yapay-zeka",
  title: "Yapay zekâ",
  description: "Yapay zekâ kullanan ürünler",
  story_markdown: "**Nasıl** başladı\n\n<script>alert(1)</script>",
  color_theme: null,
  kind: "theme",
  allow_embed: false,
  cover_url: null,
};
const PRODUCT = {
  id: "p1",
  slug: "sesli-not",
  name: "Sesli Not",
  summary: "Özet",
  category: "Web",
  maturity: "beta" as const,
  platforms: [{ code: "web", label: "Web" }],
  cover_url: null,
  curator_note: "Önce bunu dene",
  archived: true,
};
const PAGE: PublicCollectionPage = {
  query: EMPTY_COLLECTION_QUERY,
  options: {
    category: [
      { value: "web", label: "Web" },
      { value: "game", label: "Oyun" },
    ],
    maturity: [{ value: "beta", label: "Beta" }],
    platform: [],
  },
  products: [PRODUCT],
  total: 1,
  matched: 1,
  page_count: 1,
};

function show(page: Partial<PublicCollectionPage> = {}, collection = COLLECTION) {
  return render(<PublicCollectionView collection={collection} page={{ ...PAGE, ...page }} />);
}

beforeEach(() => push.mockReset());

describe("koleksiyon sayfası (US-8.2.1)", () => {
  it("renk teması yalnız giriş bölümüne uygulanır; seçilmediyse uygulanmaz (AC-8.2.1-01)", () => {
    const { container, unmount } = show({}, { ...COLLECTION, color_theme: "dark" });
    const surface = container.querySelector(`.${theme.dark}`);
    expect(surface).toContainElement(screen.getByRole("heading", { name: "Hikâye" }));
    expect(surface).not.toContainElement(screen.getByRole("heading", { name: "Ürünler" }));
    unmount();
    expect(show().container.querySelector(`.${theme.dark}, .${theme.surface}`)).toBeNull();
  });

  it("Paylaş başlık alanında çizilir (T-131)", () => {
    render(
      <PublicCollectionView collection={COLLECTION} page={PAGE} share={<button>Paylaş</button>} />,
    );
    expect(screen.getByRole("heading", { level: 1 }).closest("header")).toContainElement(
      screen.getByRole("button", { name: "Paylaş" }),
    );
  });

  it("özet şeridini ürünlerden önce gösterir; verilmezse çizmez (AC-8.2.4-01)", () => {
    const summary = { product_count: 1, maturities: [], categories: [], technologies: [] };
    const { unmount } = render(
      <PublicCollectionView collection={COLLECTION} page={PAGE} summary={summary} />,
    );
    const strip = screen.getByRole("region", { name: "Koleksiyon özeti" });
    const products = screen.getByRole("heading", { name: "Ürünler" });
    expect(strip.compareDocumentPosition(products)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    unmount();
    show();
    expect(screen.queryByRole("region", { name: "Koleksiyon özeti" })).not.toBeInTheDocument();
  });

  it("başlık, açıklama, ürün sayısı ve hikâyeyi gösterir; ham HTML çizilmez", () => {
    const { container } = show();
    expect(screen.getByRole("heading", { level: 1, name: "Yapay zekâ" })).toBeInTheDocument();
    expect(screen.getByText("Yapay zekâ kullanan ürünler")).toBeInTheDocument();
    expect(screen.getByText("1 ürün")).toBeInTheDocument();
    expect(screen.getByText("Nasıl").tagName).toBe("STRONG");
    expect(container.querySelector("script")).toBeNull();
  });

  it("hikâye ve açıklama yoksa bölümleri çizilmez", () => {
    show({}, { ...COLLECTION, description: null, story_markdown: null });
    expect(screen.queryByRole("heading", { name: "Hikâye" })).not.toBeInTheDocument();
  });

  it("kart ürüne gider; arşiv rozeti ve küratör notu gösterilir", () => {
    show();
    expect(screen.getByRole("link", { name: "Sesli Not ürününü incele" })).toHaveAttribute(
      "href",
      "/showcase/sesli-not",
    );
    expect(screen.getByText("Arşiv")).toBeInTheDocument();
    expect(screen.getByText("Küratörün notu:").parentElement).toHaveTextContent("Önce bunu dene");
  });

  it("sayfa bağlantıları arama ve filtreyi korur", () => {
    show({ query: { ...EMPTY_COLLECTION_QUERY, q: "ses", page: 2 }, page_count: 3 });
    const pages = within(screen.getByRole("navigation", { name: "Sayfalama" }));
    expect(pages.getByText("Sayfa 2 / 3")).toBeInTheDocument();
    expect(pages.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/collections/yapay-zeka?q=ses",
    );
    expect(pages.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/collections/yapay-zeka?q=ses&page=3",
    );
  });

  it.each([
    [{ total: 0, matched: 0 }, "Bu koleksiyonda şu an ürün yok.", "Vitrine dön", "/"],
    [
      { matched: 0, query: { ...EMPTY_COLLECTION_QUERY, q: "yok" } },
      "Bu koleksiyonda arama ve filtrelerine uyan ürün yok.",
      "Arama ve filtreleri temizle",
      "/collections/yapay-zeka",
    ],
    [
      { query: { ...EMPTY_COLLECTION_QUERY, page: 9 } },
      "Bu sayfada ürün yok.",
      "İlk sayfaya dön",
      "/collections/yapay-zeka",
    ],
  ])("boş durum: %#", (page, message, label, href) => {
    show({ ...page, products: [] });
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", href);
  });
});

describe("koleksiyon içi filtre", () => {
  it("filtre seçilince adres değişir, yazılmış arama da uygulanır, sayfa 1'e döner", () => {
    show({ query: { ...EMPTY_COLLECTION_QUERY, page: 2 } });
    fireEvent.change(screen.getByLabelText("Bu koleksiyonda ara"), { target: { value: "ses" } });
    expect(push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Oyun", hidden: true }));
    expect(push).toHaveBeenCalledWith("/collections/yapay-zeka?q=ses&category=game", {
      scroll: false,
    });
  });

  it("arama formu gönderince çalışır", () => {
    show();
    fireEvent.change(screen.getByLabelText("Bu koleksiyonda ara"), { target: { value: " ses " } });
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledWith("/collections/yapay-zeka?q=ses", { scroll: false });
  });

  it("adres başka yoldan değişince alanlar adrese uyar", () => {
    const { rerender } = show({
      query: { ...EMPTY_COLLECTION_QUERY, q: "ses", category: ["web"] },
    });
    expect(screen.getByRole("link", { name: "Kategori: Web filtresini kaldır" })).toHaveAttribute(
      "href",
      "/collections/yapay-zeka?q=ses",
    );
    rerender(<PublicCollectionView collection={COLLECTION} page={PAGE} />);
    expect(screen.getByLabelText("Bu koleksiyonda ara")).toHaveValue("");
    expect(screen.getByRole("checkbox", { name: "Web", hidden: true })).not.toBeChecked();
  });
});

describe("Koleksiyon bulunamadı", () => {
  it("diğer koleksiyonlara bağlantı verir", async () => {
    list_other_collections.mockResolvedValue({ ok: true, data: [{ slug: "oyun", title: "Oyun" }] });
    render(await OtherCollections());
    expect(screen.getByRole("link", { name: "Oyun" })).toHaveAttribute("href", "/collections/oyun");
  });

  it.each([
    { ok: false, error: "x" },
    { ok: true, data: [] },
  ])("okunamazsa ya da yoksa bölüm çizilmez", async (result) => {
    list_other_collections.mockResolvedValue(result);
    expect(await OtherCollections()).toBeNull();
  });
});
