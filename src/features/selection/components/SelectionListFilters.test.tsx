import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { SelectionListQuery } from "../list";
import { SelectionActiveFilters } from "./SelectionActiveFilters";
import { ARCHIVE_FILTER_HINT, SelectionListFilters } from "./SelectionListFilters";

const EMPTY: SelectionListQuery = { statuses: [], from: null, to: null, q: "", page: 1 };

/** Formun tarayıcının göndereceği adresi (GET). */
function submittedQuery(): string {
  const formElement = screen.getByRole("search", { name: "Seçki filtreleri" }) as HTMLFormElement;
  const data = new FormData(formElement);
  return new URLSearchParams(data as unknown as Record<string, string>).toString();
}

describe("seçki filtreleri (T-067 · AC-4.1.4-02 · TS-F4.1-023, -024)", () => {
  it("GET formu liste adresine gider; durum çoklu, tarih aralığı ve başlık araması vardır", () => {
    render(<SelectionListFilters query={EMPTY} />);

    const formElement = screen.getByRole("search", { name: "Seçki filtreleri" });
    expect(formElement).toHaveAttribute("method", "GET");
    expect(formElement).toHaveAttribute("action", "/review/selections");

    const statusGroup = screen.getByRole("group", { name: "Durum" });
    const boxes = within(statusGroup).getAllByRole("checkbox");
    expect(boxes.map((box) => box.closest("label")?.textContent)).toEqual([
      "Taslak",
      "Yayında",
      "Kapalı",
      "Arşiv",
    ]);
    expect(boxes.every((box) => !(box as HTMLInputElement).checked)).toBe(true);

    expect(screen.getByLabelText("Başlangıç")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Bitiş")).toHaveAttribute("type", "date");
    expect(screen.getByLabelText("Başlıkta ara")).toHaveAttribute("maxLength", "100");
  });

  it("arşivliler yalnızca Arşiv seçilince listelenir; bu kural formda yazılıdır", () => {
    render(<SelectionListFilters query={EMPTY} />);
    expect(screen.getByRole("group", { name: "Durum" })).toHaveAccessibleDescription(
      ARCHIVE_FILTER_HINT,
    );
    // Hiçbir durum seçilmeden gönderilen form `status` taşımaz: liste Arşiv hariç döner.
    expect(submittedQuery()).not.toContain("status=");
  });

  it("adresteki seçim forma yansır ve birden çok durum birlikte gönderilir", () => {
    render(
      <SelectionListFilters
        query={{
          statuses: ["published", "archived"],
          from: "2026-12-01",
          to: "2026-12-31",
          q: "İstanbul",
          page: 3,
        }}
      />,
    );

    expect(screen.getByRole("checkbox", { name: "Yayında" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Arşiv" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Taslak" })).not.toBeChecked();
    expect(screen.getByLabelText("Başlıkta ara")).toHaveValue("İstanbul");

    // Sayfa numarası gönderilmez: yeni filtre 1. sayfadan başlar.
    expect(submittedQuery()).toBe(
      "q=%C4%B0stanbul&status=published&status=archived&from=2026-12-01&to=2026-12-31",
    );
  });

  it("ters tarih aralığında uyarı gösterilir ve aralık uygulanmaz", () => {
    render(<SelectionListFilters query={{ ...EMPTY, from: "2026-12-31", to: "2026-12-01" }} />);

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Başlangıç tarihi bitiş tarihinden sonra olamaz. Tarih aralığı uygulanmadı.",
    );
    expect(screen.getByLabelText("Başlangıç")).toHaveAttribute("aria-invalid", "true");
  });
});

describe("aktif filtreler (T-067 · AC-4.1.4-03 · TS-F4.1-025)", () => {
  it("filtre yoksa hiçbir şey çizilmez", () => {
    const { container } = render(<SelectionActiveFilters query={{ ...EMPTY, page: 2 }} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("her seçim kaldırılabilir bir etikettir; temizleme hepsini kaldırır", () => {
    render(
      <SelectionActiveFilters
        query={{
          statuses: ["draft", "archived"],
          from: "2026-12-01",
          to: "2026-12-31",
          q: "Demo",
          page: 2,
        }}
      />,
    );

    const nav = screen.getByRole("navigation", { name: "Aktif filtreler" });
    const labels = within(nav)
      .getAllByRole("link")
      .map((link) => link.textContent);
    expect(labels).toEqual([
      "Arama: “Demo” ×",
      "Durum: Taslak ×",
      "Durum: Arşiv ×",
      "Başlangıç: 1 Ara 2026 ×",
      "Bitiş: 31 Ara 2026 ×",
      "Filtreleri temizle",
    ]);

    expect(screen.getByRole("link", { name: "Durum: Arşiv filtresini kaldır" })).toHaveAttribute(
      "href",
      "/review/selections?status=draft&from=2026-12-01&to=2026-12-31&q=Demo",
    );
    expect(screen.getByRole("link", { name: "Filtreleri temizle" })).toHaveAttribute(
      "href",
      "/review/selections",
    );
  });

  it("ters tarih aralığı uygulanmadığı için etiket olarak gösterilmez", () => {
    render(<SelectionActiveFilters query={{ ...EMPTY, from: "2026-12-31", to: "2026-12-01" }} />);

    expect(screen.queryByText(/Başlangıç:/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Filtreleri temizle" })).toBeInTheDocument();
  });
});
