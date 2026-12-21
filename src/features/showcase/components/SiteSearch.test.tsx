import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ok } from "@/shared/result";
import { search_header_results } from "../search-actions";
import { SiteSearch } from "./SiteSearch";

const routerPush = vi.fn();
let mockPathname = "/categories";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: routerPush }),
}));

vi.mock("../search-actions", () => ({
  search_header_results: vi.fn(),
}));

const searchMock = vi.mocked(search_header_results);

beforeEach(() => {
  mockPathname = "/categories";
  routerPush.mockClear();
  searchMock.mockReset();
  searchMock.mockResolvedValue(
    ok({
      query: "ayşe",
      products: [
        {
          id: "p1",
          slug: "ayse-harita",
          name: "Ayşe Harita",
          category_label: "Web",
          cover_url: null,
        },
      ],
      hasMoreProducts: false,
      people: [
        {
          user_id: "00000000-0000-4000-8000-000000000010",
          name: "Ayşe Yılmaz",
          headline: "Frontend Geliştirici",
          photo_url: null,
          profile_href: "/participants/00000000-0000-4000-8000-000000000010",
        },
      ],
      hasMorePeople: false,
    }),
  );
});

afterEach(() => {
  vi.useRealTimers();
});

describe("SiteSearch · ürün ve kişi araması", () => {
  it("yazdıkça Ürünler ve Kişiler gruplarını ayrı gösterir, kişi linki profil sayfasına gider", async () => {
    vi.useFakeTimers();
    render(<SiteSearch />);

    const input = screen.getByRole("searchbox", { name: "Ara" });
    fireEvent.change(input, { target: { value: "ayşe" } });

    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    const panel = screen.getByRole("region", { name: "Arama sonuçları" });
    const productsGroup = within(panel).getByRole("group", { name: "Ürünler" });
    const peopleGroup = within(panel).getByRole("group", { name: "Kişiler" });

    expect(within(productsGroup).getByRole("link", { name: /Ayşe Harita/ })).toHaveAttribute(
      "href",
      "/showcase/ayse-harita",
    );
    expect(within(peopleGroup).getByRole("link", { name: /Ayşe Yılmaz/ })).toHaveAttribute(
      "href",
      "/participants/00000000-0000-4000-8000-000000000010",
    );
    expect(within(peopleGroup).getByText("Frontend Geliştirici")).toBeVisible();
  });

  it("eşleşen sonuç yoksa boş durum mesajı gösterir", async () => {
    vi.useFakeTimers();
    searchMock.mockResolvedValueOnce(
      ok({
        query: "yok",
        products: [],
        hasMoreProducts: false,
        people: [],
        hasMorePeople: false,
      }),
    );

    render(<SiteSearch />);
    fireEvent.change(screen.getByRole("searchbox", { name: "Ara" }), { target: { value: "yok" } });

    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    expect(screen.getByRole("status")).toHaveTextContent("Eşleşen ürün veya kişi bulunamadı.");
  });

  it("ok tuşları + Enter seçili kişinin profiline gider, normal Enter vitrine yönlendirir", async () => {
    vi.useFakeTimers();
    render(<SiteSearch />);
    const input = screen.getByRole("searchbox", { name: "Ara" });

    fireEvent.change(input, { target: { value: "ayşe" } });
    await act(async () => {
      vi.advanceTimersByTime(250);
    });

    // İlk ArrowDown -> ürün (index 0), ikinci ArrowDown -> kişi (index 1).
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.keyDown(input, { key: "ArrowDown" });
    fireEvent.submit(screen.getByRole("search"));

    expect(routerPush).toHaveBeenCalledWith("/participants/00000000-0000-4000-8000-000000000010");
    expect(screen.queryByRole("region", { name: "Arama sonuçları" })).not.toBeInTheDocument();
  });

  it("Escape açılır paneli kapatır, vitrin dışında Enter /?q= adresine gider", async () => {
    vi.useFakeTimers();
    render(<SiteSearch />);
    const input = screen.getByRole("searchbox", { name: "Ara" });

    fireEvent.change(input, { target: { value: "ayşe" } });
    await act(async () => {
      vi.advanceTimersByTime(250);
    });
    expect(screen.getByRole("region", { name: "Arama sonuçları" })).toBeVisible();

    fireEvent.keyDown(input, { key: "Escape" });
    expect(screen.queryByRole("region", { name: "Arama sonuçları" })).not.toBeInTheDocument();

    fireEvent.submit(screen.getByRole("search"));
    expect(routerPush).toHaveBeenCalledWith("/?q=ay%C5%9Fe");
  });
});
