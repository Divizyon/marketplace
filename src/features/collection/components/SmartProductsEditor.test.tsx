import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const smart = vi.hoisted(() => ({
  preview_rule: vi.fn(),
  save_rule: vi.fn(),
  pin_product: vi.fn(),
  unpin_product: vi.fn(),
  exclude_product: vi.fn(),
  include_product: vi.fn(),
}));
vi.mock("../smart-actions", () => smart);
const { set_curator_note } = vi.hoisted(() => ({ set_curator_note: vi.fn() }));
vi.mock("../actions", () => ({ search_candidates: vi.fn(), set_curator_note }));

import { EMPTY_RULE, RULE_EMPTY_ERROR, type SmartContents } from "../smart-rules";
import type { CollectionProduct } from "../types";
import { SmartProductsEditor } from "./SmartProductsEditor";
import { RULE_PREVIEW_DELAY_MS } from "./SmartRuleForm";

const ID = "00000000-0000-4000-8000-0000000000aa";
const product = (id: string): CollectionProduct => ({
  id,
  name: `Ürün ${id}`,
  team_name: null,
  maturity: null,
  cover_url: null,
  archived: false,
  curator_note: null,
});
const [A, B, C, D] = ["A", "B", "C", "D"].map(product);
const OPTIONS = {
  category: [
    { value: "web", label: "Web" },
    { value: "mobile", label: "Mobil" },
  ],
  platform: [],
  maturity: [],
  technology: [],
  source: [],
  sprint_id: [],
  period_id: [],
};
const WEB = { ...EMPTY_RULE, category: "web" };
const contents = (extra: Partial<SmartContents> = {}): SmartContents => ({
  items: [A, B],
  pinned_ids: ["A"],
  hidden_pin_ids: [],
  excluded: [],
  match_count: 2,
  ...extra,
});

function show(props: Partial<Parameters<typeof SmartProductsEditor>[0]> = {}) {
  return render(
    <SmartProductsEditor
      collection_id={ID}
      initial_rule={WEB}
      options={OPTIONS}
      initial_contents={contents()}
      candidates={[D]}
      {...props}
    />,
  );
}
const button = (name: string) => screen.getByRole("button", { name });
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByRole("combobox", { name: label }), { target: { value } });
const wait_preview = () =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(RULE_PREVIEW_DELAY_MS);
  });

beforeEach(() => {
  vi.resetAllMocks();
  vi.useFakeTimers();
  smart.preview_rule.mockResolvedValue({ ok: true, data: { total: 9, items: [A, B] } });
});
afterEach(() => vi.useRealTimers());

describe("kural formu (AC-8.1.2-01, -02)", () => {
  it("kaydetmeden önce eşleşen sayıyı ve ilk ürünleri gösterir", async () => {
    show();
    choose("Kategori", "mobile");
    expect(screen.getByText(/sayılıyor/)).toBeInTheDocument();
    await wait_preview();
    expect(smart.preview_rule).toHaveBeenCalledTimes(1);
    expect(smart.preview_rule).toHaveBeenCalledWith({ ...EMPTY_RULE, category: "mobile" });
    expect(screen.getByText("9 ürün eşleşiyor")).toBeInTheDocument();
    const list = screen.getByRole("list", { name: "Eşleşen ilk ürünler" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(smart.save_rule).not.toHaveBeenCalled();
  });

  it("geç gelen eski önizlemeyi göstermez", async () => {
    let finish_first: (value: unknown) => void = () => {};
    smart.preview_rule.mockReturnValueOnce(new Promise((resolve) => (finish_first = resolve)));
    show();
    await wait_preview();
    choose("Kategori", "mobile");
    await act(async () => finish_first({ ok: true, data: { total: 77, items: [] } }));
    expect(screen.queryByText(/77/)).not.toBeInTheDocument();
    await wait_preview();
    expect(screen.getByText("9 ürün eşleşiyor")).toBeInTheDocument();
  });

  it("filtresiz kuralı göndermez", async () => {
    show();
    choose("Kategori", "");
    await wait_preview();
    expect(smart.preview_rule).not.toHaveBeenCalled();
    await act(async () => fireEvent.click(button("Kuralı kaydet")));
    expect(screen.getByText(RULE_EMPTY_ERROR)).toBeInTheDocument();
    expect(smart.save_rule).not.toHaveBeenCalled();
  });

  it("kaydedince liste güncellenir; sonraki kayıt yeni kurala koşulludur", async () => {
    smart.save_rule.mockResolvedValue({ ok: true, contents: contents({ items: [A, C] }) });
    show();
    expect(button("Kuralı kaydet")).toBeDisabled();
    const mobile = { ...EMPTY_RULE, category: "mobile" };
    choose("Kategori", "mobile");
    await act(async () => fireEvent.click(button("Kuralı kaydet")));
    expect(smart.save_rule).toHaveBeenCalledWith(ID, mobile, WEB);
    expect(screen.getByText("Kural kaydedildi.")).toBeInTheDocument();
    expect(button("Ürün C ürününü sabitle")).toBeInTheDocument();
    choose("Sıralama", "name");
    await act(async () => fireEvent.click(button("Kuralı kaydet")));
    expect(smart.save_rule).toHaveBeenLastCalledWith(ID, { ...mobile, sort_by: "name" }, mobile);
  });

  it("kural bu sırada değiştiyse yeniden kayda izin vermez, girilenler durur", async () => {
    smart.save_rule.mockResolvedValue({ ok: false, stale: true, error: "Değişti." });
    show({ initial_rule: null });
    choose("Kategori", "web");
    await act(async () => fireEvent.click(button("Kuralı kaydet")));
    expect(smart.save_rule).toHaveBeenCalledWith(ID, WEB, null);
    expect(screen.getByText("Değişti.")).toBeInTheDocument();
    expect(button("Güncel kuralı yükle")).toBeInTheDocument();
    expect(button("Kuralı kaydet")).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Kategori" })).toHaveValue("web");
  });
});

describe("sabit ve hariç ürünler (AC-8.1.2-04)", () => {
  it("sabitler ve sonucu duyurur", async () => {
    smart.pin_product.mockResolvedValue({
      ok: true,
      contents: contents({ pinned_ids: ["A", "B"] }),
    });
    show();
    expect(screen.getAllByText("Sabit")).toHaveLength(1);
    await act(async () => fireEvent.click(button("Ürün B ürününü sabitle")));
    expect(smart.pin_product).toHaveBeenCalledWith(ID, "B");
    expect(screen.getAllByText("Sabit")).toHaveLength(2);
    expect(screen.getByText("Ürün B sabitlendi.")).toBeInTheDocument();
  });

  it("üç yer doluyken sabitletmez; görünmeyen sabit de yer tutar ve kaldırılabilir", async () => {
    smart.unpin_product.mockResolvedValue({ ok: true, contents: contents() });
    show({
      initial_contents: contents({
        items: [A, B, C],
        pinned_ids: ["A", "B"],
        hidden_pin_ids: ["X"],
      }),
    });
    expect(button("Ürün C ürününü sabitle")).toBeDisabled();
    expect(button("Ürün D ürününü koleksiyona ekle")).toBeDisabled();
    await act(async () => fireEvent.click(button("Sabiti kaldır")));
    expect(smart.unpin_product).toHaveBeenCalledWith(ID, "X");
    expect(button("Ürün D ürününü koleksiyona ekle")).toBeEnabled();
  });

  it("hariç tutar ve geri alır", async () => {
    smart.exclude_product.mockResolvedValue({
      ok: true,
      contents: contents({ items: [A], excluded: [B] }),
    });
    smart.include_product.mockResolvedValue({ ok: true, contents: contents() });
    show();
    await act(async () => fireEvent.click(button("Ürün B ürününü hariç tut")));
    expect(screen.getByRole("list", { name: "Hariç tutulan ürünler" })).toHaveTextContent("Ürün B");
    await act(async () => fireEvent.click(button("Ürün B ürününü geri al")));
    expect(smart.include_product).toHaveBeenCalledWith(ID, "B");
    expect(screen.queryByText(/Hariç tutulanlar/)).not.toBeInTheDocument();
  });

  it("hatada mesaj gösterir, liste durur", async () => {
    smart.exclude_product.mockResolvedValue({ ok: false, error: "Olmadı." });
    show();
    await act(async () => fireEvent.click(button("Ürün B ürününü hariç tut")));
    expect(screen.getByText("Olmadı.")).toBeInTheDocument();
    expect(button("Ürün B ürününü hariç tut")).toBeEnabled();
  });
});

describe("küratör notu (AC-8.1.3-02)", () => {
  const write_note = async (text: string) => {
    fireEvent.click(button("Ürün B için küratör notu ekle"));
    fireEvent.change(screen.getByRole("textbox", { name: /Küratörün notu/ }), {
      target: { value: text },
    });
    await act(async () => fireEvent.click(button("Ürün B küratör notunu kaydet")));
  };
  const rows = () => within(screen.getByRole("list", { name: "Koleksiyondaki ürünler" }));

  it("akıllı koleksiyonun ürününe de yazılır; sabitler yerinde kalır", async () => {
    set_curator_note.mockResolvedValue({
      ok: true,
      contents: { items: [A, { ...B, curator_note: "Sentetik not" }], hidden_count: 0 },
    });
    show();
    await write_note("Sentetik not");
    expect(set_curator_note).toHaveBeenCalledWith(ID, "B", "Sentetik not", null);
    expect(rows().getByText("Sentetik not")).toBeInTheDocument();
    expect(rows().getByText("Sabit")).toBeInTheDocument();
  });

  it("ürün bu sırada düştüyse satır kalkar, hata liste üstünde görünür", async () => {
    set_curator_note.mockResolvedValue({
      ok: false,
      error: "Ürün artık yok.",
      contents: { items: [A], hidden_count: 0 },
    });
    show();
    await write_note("Not");
    expect(screen.getByText("Ürün artık yok.")).toBeInTheDocument();
    expect(rows().queryByText("Ürün B")).not.toBeInTheDocument();
  });
});
