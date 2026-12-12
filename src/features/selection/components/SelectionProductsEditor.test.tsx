import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  SELECTION_STALE_ERROR,
  type SelectionCandidate,
  type SelectionProductActionResult,
  type SelectionProductItem,
} from "../types";
import { SelectionProductsEditor } from "./SelectionProductsEditor";

type Action = (...args: string[]) => Promise<SelectionProductActionResult>;
const actions = vi.hoisted(() => ({
  addSelectionProduct: vi.fn<Action>(),
  removeSelectionProduct: vi.fn<Action>(),
  reorderSelectionProducts:
    vi.fn<(id: string, v: string, ids: string[]) => Promise<SelectionProductActionResult>>(),
  setSelectionProductNote: vi.fn<Action>(),
}));
vi.mock("../actions", () => actions);

// Sentetik veri.
const SELECTION_ID = "00000000-0000-4000-8000-0000000000aa";
const V1 = "2026-12-12T09:00:00.000001+00:00";
let counter = 1;
const nextVersion = () => `2026-12-12T09:00:00.${String(++counter).padStart(6, "0")}+00:00`;

beforeEach(() => {
  counter = 1;
  for (const action of Object.values(actions)) {
    action.mockReset();
    action.mockImplementation(async () => ({ ok: true, updated_at: nextVersion() }));
  }
});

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
  const onVersionChange = vi.fn<(updatedAt: string) => void>();
  render(
    <SelectionProductsEditor
      selectionId={SELECTION_ID}
      version={V1}
      onVersionChange={onVersionChange}
      initialItems={INITIAL}
      candidates={[A, B, C]}
      onSearch={vi.fn()}
    />,
  );
  return { user: userEvent.setup(), onVersionChange };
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

  it("her değişiklik sırayla kaydedilir; sonraki çağrı öncekinin döndürdüğü sürümü kullanır (AC-4.1.2-03, -04, AC-4.1.3-05)", async () => {
    const { user, onVersionChange } = setup();

    await user.click(screen.getByRole("button", { name: "Çorum Çizelgesi ürününü seçkiye ekle" }));
    await user.click(screen.getByRole("button", { name: "Ankara Atlası ürününü aşağı taşı" }));

    await waitFor(() => expect(actions.reorderSelectionProducts).toHaveBeenCalled());
    expect(actions.addSelectionProduct).toHaveBeenCalledWith(SELECTION_ID, V1, "c");
    const added = "2026-12-12T09:00:00.000002+00:00";
    expect(actions.reorderSelectionProducts).toHaveBeenCalledWith(SELECTION_ID, added, [
      "b",
      "a",
      "c",
    ]);
    await waitFor(() =>
      expect(onVersionChange).toHaveBeenLastCalledWith("2026-12-12T09:00:00.000003+00:00"),
    );
  });

  it("not kaydı düz metinle gider; boş not silme sayılır (AC-4.1.2-05)", async () => {
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Ankara Atlası için not ekle" }));
    await user.type(screen.getByLabelText(/^Not/), "Açılışta göster");
    await user.click(screen.getByRole("button", { name: "Notu kaydet" }));

    await waitFor(() =>
      expect(actions.setSelectionProductNote).toHaveBeenCalledWith(
        SELECTION_ID,
        V1,
        "a",
        "Açılışta göster",
      ),
    );
  });

  it("kayıt reddedilirse liste son kaydedilen hâline döner ve hata gösterilir (AC-4.1.2-03)", async () => {
    actions.addSelectionProduct.mockResolvedValue({
      ok: false,
      error: "Bu ürün artık yayında değil; seçkiye eklenemez.",
    });
    const { user, onVersionChange } = setup();

    await user.click(screen.getByRole("button", { name: "Çorum Çizelgesi ürününü seçkiye ekle" }));

    expect(
      await screen.findByText("Bu ürün artık yayında değil; seçkiye eklenemez."),
    ).toBeInTheDocument();
    expect(order()).toEqual(["1. Ankara Atlası", "2. Bursa Bülteni"]);
    expect(onVersionChange).not.toHaveBeenCalled();
  });

  it("başka biri seçkiyi değiştirdiyse uyarı ve 'Güncel hali yükle' gösterilir (AC-4.1.3-05)", async () => {
    actions.removeSelectionProduct.mockResolvedValue({
      ok: false,
      stale: true,
      error: SELECTION_STALE_ERROR,
    });
    const { user } = setup();

    await user.click(screen.getByRole("button", { name: "Ankara Atlası ürününü seçkiden çıkar" }));

    expect(await screen.findByText(SELECTION_STALE_ERROR)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
    expect(order()).toEqual(["1. Ankara Atlası", "2. Bursa Bülteni"]);
  });
});
