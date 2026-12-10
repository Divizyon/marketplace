import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fail, ok } from "@/shared/result";
import { ProductGridView } from "./components/ProductGridView";
import { ShowcaseFilters } from "./components/ShowcaseFilters";
import { ConnectionNotice, SafeLink } from "./safe-navigation";
import type { FilterOptions, ShowcaseQuery } from "./types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

const options: FilterOptions = {
  category: [{ value: "web", label: "Web" }],
  maturity: [],
  platform: [],
  source: [],
};
const empty: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  sort: "newest",
  page: 1,
};

function set_online(value: boolean) {
  vi.spyOn(navigator, "onLine", "get").mockReturnValue(value);
}

function Vitrin() {
  return (
    <>
      <ConnectionNotice />
      <ShowcaseFilters options={options} query={empty} />
      <SafeLink href="/?page=2">Sonraki</SafeLink>
    </>
  );
}

describe("çevrimdışı gezinme (AC-3.3.2-01)", () => {
  beforeEach(() => {
    push.mockClear();
    set_online(true);
  });
  afterEach(() => vi.restoreAllMocks());

  it("çevrimdışıyken filtre değişince router.push çağrılmaz, hata ve Yeniden Dene görünür", async () => {
    set_online(false);
    render(<Vitrin />);

    await userEvent.click(screen.getByRole("checkbox", { name: "Web" }));

    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Bağlantı yok/);
    expect(screen.getByRole("button", { name: "Yeniden Dene" })).toBeEnabled();
    // Sayfa ve filtreler yerinde kalır.
    expect(screen.getByRole("checkbox", { name: "Web" })).toBeChecked();
  });

  it("çevrimdışıyken sayfalama bağlantısı gezinmez, hata gösterir", async () => {
    set_online(false);
    render(<Vitrin />);

    await userEvent.click(screen.getByRole("link", { name: "Sonraki" }));

    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Bağlantı yok/);
  });

  it("çevrimiçiyken bağlantı Next'in kendi gezinmesine bırakılır", () => {
    render(<Vitrin />);
    fireEvent.click(screen.getByRole("link", { name: "Sonraki" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("Yeniden Dene çevrimdışıyken uyarıyı korur, çevrimiçiyken bekleyen adrese push eder", async () => {
    set_online(false);
    render(<Vitrin />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Web" }));

    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(push).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent(/Bağlantı yok/);

    set_online(true);
    await userEvent.click(screen.getByRole("button", { name: "Yeniden Dene" }));
    expect(push).toHaveBeenCalledExactlyOnceWith("/?category=web", { scroll: false });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("'online' olayında bekleyen gezinmeyi bir kez otomatik dener", async () => {
    set_online(false);
    render(<Vitrin />);
    await userEvent.click(screen.getByRole("checkbox", { name: "Web" }));

    set_online(true);
    act(() => {
      window.dispatchEvent(new Event("online"));
    });

    expect(push).toHaveBeenCalledExactlyOnceWith("/?category=web", { scroll: false });
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});

describe("hata ile boş durum ayrı gösterilir (AC-3.3.2-02)", () => {
  it("yükleme hatası uyarıdır ve Yeniden Dene içerir; filtre boşluğu içermez", () => {
    const { unmount } = render(<ProductGridView result={fail("Ürünler şu an yüklenemiyor.")} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Ürünler şu an yüklenemiyor.");
    expect(screen.getByRole("button", { name: "Yeniden Dene" })).toBeVisible();
    expect(screen.queryByText("Seçilen filtrelerle eşleşen ürün bulunamadı.")).toBeNull();
    unmount();

    render(<ProductGridView result={ok({ products: [], hasNextPage: false })} filtered />);
    expect(screen.getByRole("status")).toHaveTextContent(
      "Seçilen filtrelerle eşleşen ürün bulunamadı.",
    );
    expect(screen.queryByRole("alert")).toBeNull();
    expect(screen.queryByRole("button", { name: "Yeniden Dene" })).toBeNull();
  });
});
