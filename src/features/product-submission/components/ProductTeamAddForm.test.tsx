import { render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductTeamAddForm } from "./ProductTeamAddForm";

vi.mock("../team-actions", () => ({ addTeamMember: vi.fn() }));

let search = new URLSearchParams();
vi.mock("next/navigation", () => ({ useSearchParams: () => search }));

beforeAll(() => {
  // jsdom kaydırma yapmaz.
  Element.prototype.scrollIntoView = function scrollIntoView() {};
});

beforeEach(() => {
  search = new URLSearchParams();
});

// Sentetik veri.
const setup = () =>
  render(
    <ProductTeamAddForm
      productId="00000000-0000-4000-8000-000000000001"
      candidates={[{ value: "u1", label: "Örnek Katılımcı" }]}
      roles={[{ value: "developer", label: "Geliştirici" }]}
    />,
  );

describe("ProductTeamAddForm · kontrol listesinden gelme (AC-1.5.1-03)", () => {
  it("?focus=team ile Üye ekle vurgulanır ve katılımcı seçimine odaklanılır", () => {
    search = new URLSearchParams("focus=team");
    const { container } = setup();
    expect(container.querySelector("form")).toHaveAttribute("data-focused", "true");
    expect(screen.getByLabelText("Katılımcı")).toHaveFocus();
  });

  it("parametre yoksa vurgu ve odak yok", () => {
    const { container } = setup();
    expect(container.querySelector("form")).not.toHaveAttribute("data-focused");
    expect(screen.getByLabelText("Katılımcı")).not.toHaveFocus();
  });
});
