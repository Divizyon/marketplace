import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SelectionListQuery } from "../list";
import type { SelectionListItem } from "../types";
import {
  EMPTY_PAGE_MESSAGE,
  NO_MATCH_MESSAGE,
  NO_SELECTIONS_MESSAGE,
  SelectionList,
} from "./SelectionList";
import { SelectionPagination } from "./SelectionPagination";

const EMPTY: SelectionListQuery = { statuses: [], from: null, to: null, q: "", page: 1 };

// Sentetik veri.
function item(id: string, overrides: Partial<SelectionListItem> = {}): SelectionListItem {
  return {
    id,
    title: `Seçki ${id}`,
    event_date: "2026-12-20",
    status: "draft",
    updated_at: "2026-12-12T09:30:00.123456+00:00",
    product_count: 0,
    unpublished_count: 0,
    ...overrides,
  };
}

const ID_A = "00000000-0000-4000-8000-0000000000a1";
const ID_B = "00000000-0000-4000-8000-0000000000b2";

describe("seçki listesi (T-067 · AC-4.1.4-01 · TS-F4.1-022)", () => {
  it("başlık, tarih, durum, ürün sayısı ve son güncellenmeyi gösterir; başlık detay ekranına gider", () => {
    render(
      <SelectionList
        items={[item(ID_A, { title: "İstanbul Demo Günü", status: "published", product_count: 7 })]}
        query={EMPTY}
        filtered={false}
      />,
    );

    const headers = screen.getAllByRole("columnheader").map((th) => th.textContent);
    expect(headers).toEqual([
      "Başlık",
      "Etkinlik tarihi",
      "Durum",
      "Ürün sayısı",
      "Son güncellenme",
    ]);

    const row = screen.getByTestId(`selection-row-${ID_A}`);
    expect(within(row).getByRole("link", { name: "İstanbul Demo Günü" })).toHaveAttribute(
      "href",
      `/review/selections/${ID_A}`,
    );
    const cells = within(row).getAllByRole("cell");
    expect(cells[1]).toHaveTextContent("20 Ara 2026");
    expect(cells[2]).toHaveTextContent("Yayında");
    expect(cells[3]).toHaveTextContent("7");
    expect(cells[4]).toHaveTextContent("12 Ara 2026");
  });

  it("yayında olmayan ürünü olan seçkide T-066 ile aynı uyarıyı gösterir", () => {
    render(
      <SelectionList
        items={[
          item(ID_A, { product_count: 3, unpublished_count: 2 }),
          item(ID_B, { product_count: 3 }),
        ]}
        query={EMPTY}
        filtered={false}
      />,
    );

    expect(screen.getByTestId(`selection-unpublished-${ID_A}`)).toHaveTextContent(
      "2 ürün artık yayında değil.",
    );
    expect(screen.queryByTestId(`selection-unpublished-${ID_B}`)).not.toBeInTheDocument();
  });

  it("sunucunun sırasını (etkinlik tarihine göre yeniden eskiye) korur", () => {
    render(
      <SelectionList
        items={[
          item(ID_B, { title: "Yeni", event_date: "2027-01-10" }),
          item(ID_A, { title: "Eski", event_date: "2026-11-01" }),
        ]}
        query={EMPTY}
        filtered={false}
      />,
    );

    const titles = screen
      .getAllByRole("row")
      .slice(1)
      .map((row) => within(row).getByRole("link").textContent);
    expect(titles).toEqual(["Yeni", "Eski"]);
  });

  it("20'den fazla seçki sayfalanır: sonraki sayfa varsa Sonraki, 2. sayfada Önceki gösterilir", () => {
    const { rerender } = render(<SelectionPagination query={EMPTY} hasNextPage />);
    expect(screen.getByRole("link", { name: "Sonraki" })).toHaveAttribute(
      "href",
      "/review/selections?page=2",
    );
    expect(screen.queryByRole("link", { name: "Önceki" })).not.toBeInTheDocument();

    rerender(
      <SelectionPagination
        query={{ ...EMPTY, statuses: ["closed"], page: 2 }}
        hasNextPage={false}
      />,
    );
    expect(screen.getByRole("link", { name: "Önceki" })).toHaveAttribute(
      "href",
      "/review/selections?status=closed",
    );
    expect(screen.queryByRole("link", { name: "Sonraki" })).not.toBeInTheDocument();
    expect(screen.getByText("Sayfa 2")).toHaveAttribute("aria-current", "page");
  });

  it("tek sayfalık listede sayfalama çizilmez", () => {
    const { container } = render(<SelectionPagination query={EMPTY} hasNextPage={false} />);
    expect(container).toBeEmptyDOMElement();
  });
});

describe("sonuç yok mesajları (T-067 · AC-4.1.4-03 · TS-F4.1-025)", () => {
  it("hiç seçki yoksa oluşturmaya yönlendirir ve arşiv filtresini hatırlatır", () => {
    render(<SelectionList items={[]} query={EMPTY} filtered={false} />);

    expect(screen.getByRole("status")).toHaveTextContent(NO_SELECTIONS_MESSAGE);
    expect(screen.getByRole("status")).toHaveTextContent("“Arşiv”");
    expect(screen.getByRole("link", { name: "Yeni seçki" })).toHaveAttribute(
      "href",
      "/review/selections/new",
    );
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("filtreye uyan seçki yoksa filtre mesajı ve temizleme gösterilir", () => {
    render(<SelectionList items={[]} query={{ ...EMPTY, q: "yok" }} filtered />);

    expect(screen.getByRole("status")).toHaveTextContent(NO_MATCH_MESSAGE);
    expect(screen.getByRole("link", { name: "Filtreleri temizle" })).toHaveAttribute(
      "href",
      "/review/selections",
    );
  });

  it("sonuçların ötesindeki bir sayfada ilk sayfaya dönüş önerilir", () => {
    render(<SelectionList items={[]} query={{ ...EMPTY, q: "demo", page: 9 }} filtered />);

    expect(screen.getByRole("status")).toHaveTextContent(EMPTY_PAGE_MESSAGE);
    expect(screen.getByRole("link", { name: "İlk sayfaya dön" })).toHaveAttribute(
      "href",
      "/review/selections?q=demo",
    );
  });
});

describe("Diğer (CU-z8r3fee69f)", () => {
  const many = Array.from({ length: 9 }, (_, index) =>
    item(`00000000-0000-4000-8000-0000000001${String(index).padStart(2, "0")}`),
  );

  it("sayfanın ilk 5 seçkisini gösterir, kalanı Diğer (4) ile açar", () => {
    render(<SelectionList items={many} query={EMPTY} filtered={false} />);
    expect(screen.getAllByTestId(/^selection-row-/)).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "4 seçki daha göster" }));
    expect(screen.getAllByTestId(/^selection-row-/)).toHaveLength(9);
  });

  it("sayfalama bağlantıları Diğer'in dışındadır, gizli satırlar varken de görünür", () => {
    render(
      <>
        <SelectionList items={many} query={EMPTY} filtered={false} />
        <SelectionPagination query={EMPTY} hasNextPage />
      </>,
    );
    expect(screen.getAllByTestId(/^selection-row-/)).toHaveLength(5);
    expect(screen.getByRole("link", { name: /Sonraki/ })).toBeInTheDocument();
  });
});
