import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewQueueFilters } from "./ReviewQueueFilters";

const sources = [
  { code: "program", label: "Program" },
  { code: "hackathon", label: "Hackathon" },
];

const OWNER_1 = "00000000-0000-4000-8000-000000000101";
const OWNER_2 = "00000000-0000-4000-8000-000000000102";
const owners = [
  { userId: OWNER_1, label: "Ada Kaya" },
  { userId: OWNER_2, label: "Adı görüntülenemiyor" },
];

describe("ReviewQueueFilters", () => {
  it("durum, kaynak ve Ürün Sahibi filtrelerini URL değerleriyle gösterir, sprint gizlidir", () => {
    render(
      <ReviewQueueFilters
        filter={{ status: "revision", source: "hackathon", owner: OWNER_2 }}
        sources={sources}
        owners={owners}
      />,
    );

    expect(screen.getByLabelText("Durum")).toHaveValue("revision");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("hackathon");
    const ownerSelect = screen.getByLabelText("Ürün Sahibi");
    expect(ownerSelect).toBeEnabled();
    expect(ownerSelect).toHaveAttribute("name", "owner");
    expect(ownerSelect).toHaveValue(OWNER_2);
    expect(screen.queryByLabelText(/başvuran ekip/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/sprint/i)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("AC-04: Ürün Sahibi seçeneklerini kuyruktaki sahiplerden listeler", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={owners} />);

    const ownerSelect = screen.getByLabelText("Ürün Sahibi");
    const options = within(ownerSelect).getAllByRole("option");
    expect(options.map((option) => [option.getAttribute("value"), option.textContent])).toEqual([
      ["", "Tümü"],
      [OWNER_1, "Ada Kaya"],
      [OWNER_2, "Adı görüntülenemiyor"],
    ]);
  });

  it("yalnızca Ürün Sahibi filtresi aktifken de Temizle linkini gösterir", () => {
    render(<ReviewQueueFilters filter={{ owner: OWNER_1 }} sources={sources} owners={owners} />);

    expect(screen.getByLabelText("Ürün Sahibi")).toHaveValue(OWNER_1);
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("aktif filtre yoksa Temizle linkini göstermez", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={[]} />);

    expect(screen.getByLabelText("Durum")).toHaveValue("");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("");
    expect(screen.getByLabelText("Ürün Sahibi")).toHaveValue("");
    expect(screen.queryByRole("link", { name: "Temizle" })).not.toBeInTheDocument();
  });
});
