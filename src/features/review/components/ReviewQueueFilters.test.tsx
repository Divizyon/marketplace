import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ReviewQueueFilters } from "./ReviewQueueFilters";

const sources = [
  { code: "program", label: "Program" },
  { code: "hackathon", label: "Hackathon" },
];

const OWNER_1 = "00000000-0000-4000-8000-000000000101";
const OWNER_2 = "00000000-0000-4000-8000-000000000102";
const sprints = [
  {
    id: 4,
    name: "Sprint 4",
    iteration_name: "İterasyon 4",
    starts_on: "2026-12-07",
    ends_on: "2026-12-13",
    label: "Sprint 4",
  },
  {
    id: 3,
    name: "Sprint 3",
    iteration_name: "İterasyon 3",
    starts_on: "2026-11-30",
    ends_on: "2026-12-06",
    label: "Sprint 3",
  },
];

const owners = [
  { userId: OWNER_1, label: "Ada Kaya" },
  { userId: OWNER_2, label: "Adı görüntülenemiyor" },
];

describe("ReviewQueueFilters", () => {
  it("durum, kaynak, Ürün Sahibi ve sprint filtrelerini URL değerleriyle gösterir", () => {
    render(
      <ReviewQueueFilters
        filter={{ status: "revision", source: "hackathon", owner: OWNER_2, sprint: 3 }}
        sources={sources}
        owners={owners}
        sprints={sprints}
      />,
    );

    expect(screen.getByLabelText("Durum")).toHaveValue("revision");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("hackathon");
    const ownerSelect = screen.getByLabelText("Ürün Sahibi");
    expect(ownerSelect).toBeEnabled();
    expect(ownerSelect).toHaveAttribute("name", "owner");
    expect(ownerSelect).toHaveValue(OWNER_2);
    expect(screen.queryByLabelText(/başvuran ekip/i)).not.toBeInTheDocument();
    const sprintSelect = screen.getByLabelText("Sprint");
    expect(sprintSelect).toHaveAttribute("name", "sprint");
    expect(sprintSelect).toHaveValue("3");
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("AC-04: Ürün Sahibi seçeneklerini kuyruktaki sahiplerden listeler", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={owners} sprints={sprints} />);

    const ownerSelect = screen.getByLabelText("Ürün Sahibi");
    const options = within(ownerSelect).getAllByRole("option");
    expect(options.map((option) => [option.getAttribute("value"), option.textContent])).toEqual([
      ["", "Tümü"],
      [OWNER_1, "Ada Kaya"],
      [OWNER_2, "Adı görüntülenemiyor"],
    ]);
  });

  it("yalnızca Ürün Sahibi filtresi aktifken de Temizle linkini gösterir", () => {
    render(
      <ReviewQueueFilters
        filter={{ owner: OWNER_1 }}
        sources={sources}
        owners={owners}
        sprints={sprints}
      />,
    );

    expect(screen.getByLabelText("Ürün Sahibi")).toHaveValue(OWNER_1);
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("aktif filtre yoksa Temizle linkini göstermez", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={[]} sprints={sprints} />);

    expect(screen.getByLabelText("Durum")).toHaveValue("");
    expect(screen.getByLabelText("Kaynak")).toHaveValue("");
    expect(screen.getByLabelText("Ürün Sahibi")).toHaveValue("");
    expect(screen.getByLabelText("Sprint")).toHaveValue("");
    expect(screen.queryByRole("link", { name: "Temizle" })).not.toBeInTheDocument();
  });

  it("TS-F2.1-008: sprint seçenekleri liste sırasıyla (aktif en üstte), ilk seçenek Tümü", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={[]} sprints={sprints} />);

    const options = within(screen.getByLabelText("Sprint")).getAllByRole("option");
    expect(options.map((option) => [option.getAttribute("value"), option.textContent])).toEqual([
      ["", "Tümü"],
      ["4", "Sprint 4"],
      ["3", "Sprint 3"],
    ]);
  });

  it("yalnızca sprint filtresi aktifken de Temizle linkini gösterir", () => {
    render(
      <ReviewQueueFilters filter={{ sprint: 4 }} sources={sources} owners={[]} sprints={sprints} />,
    );

    expect(screen.getByLabelText("Sprint")).toHaveValue("4");
    expect(screen.getByRole("link", { name: "Temizle" })).toHaveAttribute("href", "/review");
  });

  it("sprint listesi okunamazsa seçim devre dışı ve nedeni okunur", () => {
    render(<ReviewQueueFilters filter={{}} sources={sources} owners={[]} sprints={null} />);

    const sprintSelect = screen.getByLabelText("Sprint");
    expect(sprintSelect).toBeDisabled();
    expect(sprintSelect).toHaveAccessibleDescription("Sprint listesi şu an okunamadı.");
  });
});

describe("ReviewQueueFilters · arama (CU-z8r3fee69f)", () => {
  it("q alanı mevcut GET formunun içinde, değerle dolu gelir", () => {
    render(<ReviewQueueFilters filter={{ q: "ıstanbul" }} sources={[]} owners={[]} sprints={[]} />);
    const form = screen.getByRole("form", { name: "İnceleme kuyruğu filtreleri" });
    const input = screen.getByRole("searchbox", { name: "Ürün ara" });
    expect(form).toContainElement(input);
    expect(input).toHaveAttribute("name", "q");
    expect(input).toHaveValue("ıstanbul");
    expect(screen.getByRole("link", { name: "Temizle" })).toBeInTheDocument();
  });
});
