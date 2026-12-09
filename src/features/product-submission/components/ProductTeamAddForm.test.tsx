import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addTeamMember } from "../team-actions";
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
      candidates={[{ value: "00000000-0000-4000-8000-00000000000d", label: "Örnek Katılımcı" }]}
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

it("artık seçeneklerde yer almayan rolü gönderimden önce alan hatasıyla reddeder", async () => {
  setup();
  fireEvent.change(screen.getByLabelText("Katılımcı"), {
    target: { value: "00000000-0000-4000-8000-00000000000d" },
  });
  const role = screen.getByRole("combobox", { name: "Proje rolü" });
  vi.mocked(addTeamMember).mockResolvedValueOnce({
    fieldErrors: { project_role: "Geçersiz proje rolü." },
  });
  const oldOption = screen.getByRole<HTMLOptionElement>("option", { name: "Geliştirici" });
  oldOption.value = "retired-role";
  fireEvent.change(role, { target: { value: "retired-role" } });
  fireEvent.click(screen.getByRole("button", { name: "Ekibe ekle" }));

  expect(await screen.findByText("Geçersiz proje rolü.")).toBeVisible();
  expect(role).toHaveAccessibleDescription("Geçersiz proje rolü.");
  expect(addTeamMember).not.toHaveBeenCalled();
});
