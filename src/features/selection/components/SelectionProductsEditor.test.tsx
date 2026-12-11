import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SelectionCandidate, SelectionProductItem } from "../types";
import { SelectionProductsEditor } from "./SelectionProductsEditor";

function candidate(id: string, name: string): SelectionCandidate {
  return { id, name, team_name: "Squad 03", maturity: "beta", cover_url: null };
}

const A = candidate("a", "Ankara Atlası");
const B = candidate("b", "Bursa Bülteni");
const C = candidate("c", "Çorum Çizelgesi");

const INITIAL: SelectionProductItem[] = [
  { product: A, position: 1, note: null },
  { product: B, position: 2, note: null },
];

function setup() {
  render(
    <SelectionProductsEditor initialItems={INITIAL} candidates={[A, B, C]} onSearch={vi.fn()} />,
  );
  return { user: userEvent.setup() };
}

const selectedList = () => screen.getByRole("list", { name: "Seçkideki ürünler" });

/** Seçkideki ürünler, ekrandaki numarasıyla: "1. Ankara Atlası". */
function order() {
  return within(selectedList())
    .getAllByRole("listitem")
    .filter((li) => li.parentElement === selectedList())
    .map((li) => li.querySelector("[class*='name']")?.textContent);
}

describe("SelectionProductsEditor", () => {
  it("eklenen ürün listenin sonuna yerleşir ve 'Eklendi' olur (AC-4.1.2-03 · TS-F4.1-011)", async () => {
    const { user } = setup();
    expect(screen.getByRole("button", { name: "Ankara Atlası seçkiye eklendi" })).toBeDisabled();

    await user.click(screen.getByRole("button", { name: "Çorum Çizelgesi ürününü seçkiye ekle" }));

    expect(order()).toEqual(["1. Ankara Atlası", "2. Bursa Bülteni", "3. Çorum Çizelgesi"]);
    expect(screen.getByRole("button", { name: "Çorum Çizelgesi seçkiye eklendi" })).toBeDisabled();
    expect(screen.getByRole("heading", { name: "Seçkideki ürünler (3)" })).toBeInTheDocument();
  });

  it("yukarı/aşağı butonlarıyla sıra değişir, numaralar güncellenir, odak taşınan üründe kalır (AC-4.1.2-04 · TS-F4.1-012)", async () => {
    const { user } = setup();
    const down = screen.getByRole("button", { name: "Ankara Atlası ürününü aşağı taşı" });
    expect(
      screen.getByRole("button", { name: "Ankara Atlası ürününü yukarı taşı" }),
    ).toBeDisabled();

    await user.click(down);

    expect(order()).toEqual(["1. Bursa Bülteni", "2. Ankara Atlası"]);
    expect(screen.getByRole("status")).toHaveTextContent("Ankara Atlası 2. sıraya taşındı.");
    // Sona gelen ürünün "aşağı" butonu devre dışıdır; odak "yukarı" butonuna geçer.
    expect(screen.getByRole("button", { name: "Ankara Atlası ürününü yukarı taşı" })).toHaveFocus();

    await user.keyboard("{Enter}");
    expect(order()).toEqual(["1. Ankara Atlası", "2. Bursa Bülteni"]);
  });

  it("sürükle-bırak ile sıra değişir (AC-4.1.2-04 · TS-F4.1-013)", () => {
    setup();
    const target = screen.getByTestId("drag-handle-a").closest("li")!;

    fireEvent.dragStart(screen.getByTestId("drag-handle-b"));
    fireEvent.dragOver(target);
    fireEvent.drop(target);

    expect(order()).toEqual(["1. Bursa Bülteni", "2. Ankara Atlası"]);
  });

  it("not eklenir, not simgesi gösterilir; ürün çıkarılınca not silinir (AC-4.1.2-05 · TS-F4.1-014)", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Ankara Atlası için not ekle" }));
    expect(screen.getByText("0/500")).toBeInTheDocument();
    expect(screen.getByText(/yalnızca sunucu görünümünde görünür/)).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Not/), "Açılışta göster");
    await user.click(screen.getByRole("button", { name: "Notu kaydet" }));

    expect(screen.getByTestId("note-mark-a")).toHaveTextContent("Not var");

    await user.click(screen.getByRole("button", { name: "Ankara Atlası ürününü seçkiden çıkar" }));
    expect(screen.queryByTestId("note-mark-a")).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Ankara Atlası ürününü seçkiye ekle" }));
    expect(order()).toEqual(["1. Bursa Bülteni", "2. Ankara Atlası"]);
    expect(screen.queryByTestId("note-mark-a")).not.toBeInTheDocument();
  });
});
