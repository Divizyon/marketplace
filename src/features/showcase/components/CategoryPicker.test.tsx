import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CategoryPicker } from "./CategoryPicker";

const CATEGORIES = [
  { value: "arac", label: "Üretkenlik aracı", unit: "yazilim" },
  { value: "oyun", label: "Işık oyunu", unit: "yazilim" },
  { value: "klip", label: "Kısa klip", unit: "yeni_medya" },
  { value: "film", label: "Kısa film", unit: "animasyon" },
  { value: "diger", label: "Diğer", unit: null },
];

function setup(value = "") {
  const on_select = vi.fn();
  const user = userEvent.setup();
  render(<CategoryPicker categories={CATEGORIES} value={value} on_select={on_select} />);
  const open = () => user.click(screen.getByRole("button", { name: /^Kategori:/ }));
  return { on_select, user, open };
}

describe("CategoryPicker", () => {
  it("kapalıyken seçili kategorinin adını gösterir, panel kapalıdır", () => {
    setup("klip");
    expect(screen.getByRole("button", { name: "Kategori: Kısa klip" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    expect(screen.queryByRole("listbox")).toBeNull();
  });

  it("seçim yoksa Tüm kategoriler yazar", () => {
    setup();
    expect(screen.getByRole("button", { name: "Kategori: Tüm kategoriler" })).toBeInTheDocument();
  });

  it("açılınca arama kutusuna odaklanır, birim başlıkları ve seçenekler görünür", async () => {
    const { open } = setup("oyun");
    await open();
    expect(screen.getByRole("combobox", { name: "Kategori ara" })).toHaveFocus();
    const list = screen.getByRole("listbox", { name: "Kategori" });
    expect(within(list).getAllByRole("option")).toHaveLength(6);
    expect(within(list).getByRole("option", { name: "Işık oyunu" })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(within(list).getByText("Yeni Medya")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("5 kategori");
  });

  it("yazdıkça süzer; Türkçe büyük/küçük harfi doğru eşler", async () => {
    const { open, user } = setup();
    await open();
    await user.type(screen.getByRole("combobox"), "ışık");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Işık oyunu"]);
    expect(screen.getByRole("status")).toHaveTextContent("1 kategori");
  });

  it("eşleşme yoksa bunu söyler ve Tüm kategoriler satırını göstermez", async () => {
    const { open, user } = setup();
    await open();
    await user.type(screen.getByRole("combobox"), "zzz");
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByRole("status")).toHaveTextContent("Eşleşen kategori yok");
  });

  it("tıklanan kategoriyi bildirir ve paneli kapatır", async () => {
    const { open, user, on_select } = setup();
    await open();
    await user.click(screen.getByRole("option", { name: "Kısa film" }));
    expect(on_select).toHaveBeenCalledExactlyOnceWith("film");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /^Kategori:/ })).toHaveFocus();
  });

  it("Tüm kategoriler satırı boş değer bildirir", async () => {
    const { open, user, on_select } = setup("film");
    await open();
    await user.click(screen.getByRole("option", { name: "Tüm kategoriler" }));
    expect(on_select).toHaveBeenCalledExactlyOnceWith("");
  });

  it("ok tuşları etkin satırı gezdirir, Enter seçer", async () => {
    const { open, user, on_select } = setup();
    await open();
    const input = screen.getByRole("combobox");
    expect(input).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[0].id);
    await user.keyboard("{ArrowDown}{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", screen.getAllByRole("option")[2].id);
    await user.keyboard("{ArrowUp}{Enter}");
    expect(on_select).toHaveBeenCalledExactlyOnceWith("arac");
  });

  it("açılışta etkin satır seçili kategoridir", async () => {
    const { open } = setup("film");
    await open();
    expect(screen.getByRole("combobox")).toHaveAttribute(
      "aria-activedescendant",
      screen.getByRole("option", { name: "Kısa film" }).id,
    );
  });

  it("ok tuşları uçlarda taşmaz; Home ve End uçlara gider", async () => {
    const { open, user } = setup();
    await open();
    const input = screen.getByRole("combobox");
    const options = screen.getAllByRole("option");
    await user.keyboard("{ArrowUp}");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
    await user.keyboard("{End}");
    expect(input).toHaveAttribute("aria-activedescendant", options.at(-1)?.id);
    await user.keyboard("{ArrowDown}");
    expect(input).toHaveAttribute("aria-activedescendant", options.at(-1)?.id);
    await user.keyboard("{Home}");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
  });

  it("Esc paneli kapatır, bir sonraki açılışta arama temiz gelir", async () => {
    const { open, user } = setup();
    await open();
    await user.type(screen.getByRole("combobox"), "kısa");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).toBeNull();
    expect(screen.getByRole("button", { name: /^Kategori:/ })).toHaveFocus();
    await open();
    expect(screen.getByRole("combobox")).toHaveValue("");
    expect(screen.getAllByRole("option")).toHaveLength(6);
  });
});
