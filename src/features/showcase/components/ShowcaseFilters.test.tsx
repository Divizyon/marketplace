import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { FilterOptions, ShowcaseQuery } from "../types";
import { ShowcaseFilters } from "./ShowcaseFilters";
import { SiteSearch } from "./SiteSearch";

const push = vi.fn();
vi.mock("../safe-navigation", () => ({ useSafeNavigate: () => push }));
vi.mock("../search-actions", () => ({
  search_header_results: vi.fn(async (q: string) => ({
    ok: true,
    data: { query: q, products: [], hasMoreProducts: false, people: [], hasMorePeople: false },
  })),
}));

// Arama kutusu üst menüdedir (SiteSearch); vitrin sayfasında olduğumuzu varsayıyoruz.
const routerPush = vi.fn();
vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: routerPush }),
}));

/** Üst menüdeki arama kutusu ile vitrin filtre formu birlikte: sayfadaki gibi. */
function Showcase({ options, query }: { options: FilterOptions; query: ShowcaseQuery }) {
  return (
    <>
      <SiteSearch />
      <ShowcaseFilters options={options} query={query} />
    </>
  );
}

/** Filtre çubuğu "Filtreler" düğmesiyle açılır (DESIGN.md · Filtre). */
function openFilters() {
  fireEvent.click(screen.getByText("Filtreler"));
}

const options: FilterOptions = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  maturity: [
    { value: "demo", label: "Demo" },
    { value: "beta", label: "Beta" },
    { value: "live", label: "Yayında" },
    { value: "discontinued", label: "Durduruldu" },
  ],
  platform: [{ value: "ios", label: "iOS" }],
  source: [],
  technology: [
    { value: "react", label: "React" },
    { value: "next_js", label: "Next.js" },
  ],
  sprint: [
    { value: "12", label: "Sprint 3" },
    { value: "7", label: "Sprint 2" },
  ],
  period: [
    { value: "00000000-0000-4000-8000-0000000000a1", label: "2026", count: 3 },
    { value: "00000000-0000-4000-8000-0000000000a2", label: "2025", count: 1 },
  ],
};

const empty: ShowcaseQuery = {
  q: "",
  category: [],
  maturity: [],
  platform: [],
  source: [],
  technology: [],
  sprint: [],
  period: [],
  sort: "newest",
  page: 1,
};

beforeEach(() => {
  push.mockClear();
  routerPush.mockClear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("ShowcaseFilters", () => {
  it("filtreleri ve üç sıralama seçeneğini gösterir; seçeneği olmayan filtreyi gizler", () => {
    render(<Showcase options={options} query={empty} />);
    openFilters();

    expect(screen.getByRole("group", { name: "Kategori" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Olgunluk Seviyesi" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Platform" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Teknoloji" })).toBeVisible();
    expect(screen.queryByRole("group", { name: "Kaynak" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      "En Yeni",
      "Son Güncellenen",
      "Ada Göre (A–Z)",
    ]);
  });

  it("filtre çubuğu kapalı başlar, Filtreler düğmesi etkin filtre sayısını gösterir", () => {
    render(<Showcase options={options} query={{ ...empty, category: ["web"], sprint: ["7"] }} />);

    // Kategori hapları panelin dışında, her zaman görünür; sayaç panel içindeki filtreleri sayar.
    expect(screen.getByRole("group", { name: "Kategori" })).toBeVisible();
    expect(screen.getByRole("group", { name: "Olgunluk Seviyesi" })).not.toBeVisible();
    expect(screen.getByText("Filtreler")).toHaveTextContent("Filtreler, etkin filtre: 1");
    openFilters();
    expect(screen.getByRole("group", { name: "Olgunluk Seviyesi" })).toBeVisible();
  });

  it("adresteki seçimleri işaretli gösterir", () => {
    render(
      <ShowcaseFilters
        options={options}
        query={{ ...empty, category: ["mobile"], maturity: ["beta", "live"], sort: "updated" }}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Mobil" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Web" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Beta" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Yayında" })).toBeChecked();
    expect(screen.getByRole("combobox", { name: "Sırala" })).toHaveValue("updated");
  });

  it("kutu işaretlenince adresi hemen günceller ve geçmişe ekler (AC-3.4.1-01, -03)", () => {
    render(<Showcase options={options} query={{ ...empty, category: ["web"] }} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Mobil" }));

    expect(push).toHaveBeenCalledExactlyOnceWith("/?category=web&category=mobile", {
      scroll: false,
    });
  });

  it("işaret kaldırılınca ve sıralama değişince yeni adrese gider", () => {
    render(<Showcase options={options} query={{ ...empty, maturity: ["beta"] }} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Beta" }));
    expect(push).toHaveBeenLastCalledWith("/", { scroll: false });

    fireEvent.change(screen.getByRole("combobox", { name: "Sırala" }), {
      target: { value: "name" },
    });
    expect(push).toHaveBeenLastCalledWith("/?sort=name", { scroll: false });
  });

  it("seçim ya da sıralama değişince 1. sayfaya döner", () => {
    render(<Showcase options={options} query={{ ...empty, category: ["web"], page: 3 }} />);

    fireEvent.click(screen.getByRole("checkbox", { name: "Mobil" }));
    expect(push).toHaveBeenLastCalledWith("/?category=web&category=mobile", { scroll: false });

    fireEvent.change(screen.getByRole("combobox", { name: "Sırala" }), {
      target: { value: "name" },
    });
    expect(push).toHaveBeenLastCalledWith("/?category=web&category=mobile&sort=name", {
      scroll: false,
    });
  });

  it("teknolojide çoklu seçim yapılır, diğer filtrelerle birlikte adrese yazılır (T-061)", () => {
    render(
      <ShowcaseFilters
        options={options}
        query={{ ...empty, category: ["web"], technology: ["next_js"] }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: "Next.js" })).toBeChecked();

    fireEvent.click(screen.getByRole("checkbox", { name: "React" }));

    expect(push).toHaveBeenCalledExactlyOnceWith(
      "/?category=web&technology=react&technology=next_js",
      { scroll: false },
    );
  });

  it("sprint grubu kaynak seçiminden bağımsız görünür, en yeni sprint önce gelir (T-061)", () => {
    render(<Showcase options={options} query={empty} />);

    const group = screen.getByRole("group", { name: "Sprint" });
    expect(group).toHaveTextContent("Yalnızca kaynağı Sprint case olan ürünler listelenir.");
    expect(
      screen.getAllByRole("checkbox").filter((box) => box.getAttribute("name") === "sprint"),
    ).toEqual([
      screen.getByRole("checkbox", { name: "Sprint 3" }),
      screen.getByRole("checkbox", { name: "Sprint 2" }),
    ]);
  });

  it("sprintte çoklu seçim yapılır, sprint kimliği adrese yazılır (T-061)", () => {
    render(<Showcase options={options} query={{ ...empty, sprint: ["7"] }} />);
    expect(screen.getByRole("checkbox", { name: "Sprint 2" })).toBeChecked();

    fireEvent.click(screen.getByRole("checkbox", { name: "Sprint 3" }));

    expect(push).toHaveBeenCalledExactlyOnceWith("/?sprint=12&sprint=7", { scroll: false });
  });

  it("sprint seçeneği yoksa sprint grubu gösterilmez", () => {
    render(<Showcase options={{ ...options, sprint: [] }} query={empty} />);

    expect(screen.queryByRole("group", { name: "Sprint" })).not.toBeInTheDocument();
  });

  it("dönemleri en yeniden eskiye, yanında ürün sayısıyla gösterir (T-095, AC-6.4.1)", () => {
    render(<Showcase options={options} query={empty} />);
    openFilters();

    const group = screen.getByRole("group", { name: "Dönem" });
    expect(group).toHaveTextContent("2026, ürün sayısı: 3");
    expect(
      screen.getAllByRole("checkbox").filter((box) => box.getAttribute("name") === "period"),
    ).toEqual([
      screen.getByRole("checkbox", { name: /^2026, ürün sayısı: ?3$/ }),
      screen.getByRole("checkbox", { name: /^2025, ürün sayısı: ?1$/ }),
    ]);
    // Sayısı olmayan seçeneklerde sayı yoktur.
    expect(screen.getByRole("checkbox", { name: "Web" })).toBeInTheDocument();
  });

  it("dönemde çoklu seçim yapılır, diğer filtreler ve aramayla birlikte adrese yazılır (T-095)", () => {
    render(
      <Showcase
        options={options}
        query={{
          ...empty,
          q: "harita",
          category: ["web"],
          period: ["00000000-0000-4000-8000-0000000000a2"],
        }}
      />,
    );
    expect(screen.getByRole("checkbox", { name: /^2025, ürün sayısı: ?1$/ })).toBeChecked();

    fireEvent.click(screen.getByRole("checkbox", { name: /^2026, ürün sayısı: ?3$/ }));

    expect(push).toHaveBeenCalledExactlyOnceWith(
      "/?q=harita&category=web&period=00000000-0000-4000-8000-0000000000a1&period=00000000-0000-4000-8000-0000000000a2",
      { scroll: false },
    );
  });

  it("ürünü olan dönem yoksa dönem grubu gösterilmez", () => {
    render(<Showcase options={{ ...options, period: [] }} query={empty} />);

    expect(screen.queryByRole("group", { name: "Dönem" })).not.toBeInTheDocument();
  });

  it("arama kutusunu adresteki metinle gösterir", () => {
    render(<Showcase options={options} query={{ ...empty, q: "harita" }} />);

    expect(screen.getByRole("searchbox", { name: "Ara" })).toHaveValue("harita");
    expect(screen.getByRole("searchbox", { name: "Ara" })).toHaveAttribute("maxLength", "100");
  });

  it("yazma durunca aramayı filtrelerle birlikte adrese yazar, her tuşta değil (AC-3.4.2-03)", () => {
    vi.useFakeTimers();
    render(<Showcase options={options} query={{ ...empty, category: ["web"] }} />);
    const box = screen.getByRole("searchbox", { name: "Ara" });

    fireEvent.change(box, { target: { value: "İst" } });
    act(() => vi.advanceTimersByTime(200));
    fireEvent.change(box, { target: { value: "  İstanbul  " } });
    expect(push).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(300));
    expect(push).toHaveBeenCalledExactlyOnceWith("/?q=%C4%B0stanbul&category=web", {
      scroll: false,
    });
  });

  it("Enter'da beklemeden arar", () => {
    vi.useFakeTimers();
    render(<Showcase options={options} query={empty} />);
    const box = screen.getByRole("searchbox", { name: "Ara" });

    fireEvent.change(box, { target: { value: "harita" } });
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledExactlyOnceWith("/?q=harita", { scroll: false });

    act(() => vi.advanceTimersByTime(1000));
    expect(push).toHaveBeenCalledOnce();
  });

  it("filtre değişince yazılan aramayı da taşır", () => {
    render(<Showcase options={options} query={empty} />);

    fireEvent.change(screen.getByRole("searchbox", { name: "Ara" }), {
      target: { value: "harita" },
    });
    fireEvent.click(screen.getByRole("checkbox", { name: "Web" }));

    expect(push).toHaveBeenLastCalledWith("/?q=harita&category=web", { scroll: false });
  });

  it("adresteki arama başka yoldan değişince (geri tuşu) kutuyu günceller", () => {
    const { rerender } = render(<Showcase options={options} query={{ ...empty, q: "harita" }} />);

    rerender(<Showcase options={options} query={{ ...empty, q: "rehber" }} />);
    expect(screen.getByRole("searchbox", { name: "Ara" })).toHaveValue("rehber");
  });

  it("kendi gönderdiği aramanın adrese yansıması, sonradan yazılanı silmez", () => {
    const { rerender } = render(<Showcase options={options} query={empty} />);
    const box = screen.getByRole("searchbox", { name: "Ara" });

    fireEvent.change(box, { target: { value: "har" } });
    fireEvent.submit(screen.getByRole("search"));
    fireEvent.change(box, { target: { value: "harita" } });
    // Gönderilen "har" adrese yansır; kullanıcı bu arada "harita" yazmıştır.
    rerender(<Showcase options={options} query={{ ...empty, q: "har" }} />);

    expect(screen.getByRole("searchbox", { name: "Ara" })).toHaveValue("harita");
  });
});

describe("ShowcaseFilters · vitrin dönem sekmeleri (T-139)", () => {
  const A1 = "00000000-0000-4000-8000-0000000000a1";
  const A2 = "00000000-0000-4000-8000-0000000000a2";

  it("filtre paneli, kategori hapları ve sıralama yok; Tümü ve dönemler en yeni solda", () => {
    render(<ShowcaseFilters options={options} query={empty} periodOnly />);
    expect(screen.queryByText("Filtreler")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(screen.queryByRole("combobox")).not.toBeInTheDocument();
    expect(screen.getAllByRole("radio").map((radio) => radio.parentElement?.textContent)).toEqual([
      "Tümü",
      "2026",
      "2025",
    ]);
    expect(screen.getByRole("radio", { name: "Tümü" })).toBeChecked();
  });

  it("sekmeye basınca tek döneme iner; arama, diğer seçimler ve sıralama korunur", () => {
    render(
      <ShowcaseFilters
        options={options}
        query={{ ...empty, q: "harita", category: ["web"], period: [A2], sort: "name" }}
        periodOnly
      />,
    );
    expect(screen.getByRole("radio", { name: "2025" })).toBeChecked();

    fireEvent.click(screen.getByRole("radio", { name: "2026" }));
    expect(push).toHaveBeenCalledExactlyOnceWith(`/?q=harita&category=web&period=${A1}&sort=name`, {
      scroll: false,
    });
  });

  it("Tümü dönemi kaldırır", () => {
    render(<ShowcaseFilters options={options} query={{ ...empty, period: [A1] }} periodOnly />);
    fireEvent.click(screen.getByRole("radio", { name: "Tümü" }));
    expect(push).toHaveBeenCalledExactlyOnceWith("/", { scroll: false });
  });

  it("adreste birden çok dönem varsa hiçbir sekme seçili görünmez", () => {
    render(<ShowcaseFilters options={options} query={{ ...empty, period: [A1, A2] }} periodOnly />);
    for (const radio of screen.getAllByRole("radio")) expect(radio).not.toBeChecked();
  });

  it("ürünü olan dönem yoksa sekmeler çizilmez, arama yine çalışır", () => {
    vi.useFakeTimers();
    render(
      <>
        <SiteSearch />
        <ShowcaseFilters options={{ ...options, period: [] }} query={empty} periodOnly />
      </>,
    );
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Ara" }), {
      target: { value: "harita" },
    });
    fireEvent.submit(screen.getByRole("search"));
    expect(push).toHaveBeenCalledExactlyOnceWith("/?q=harita", { scroll: false });
  });
});
