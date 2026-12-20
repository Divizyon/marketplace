import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  add_collection_product: vi.fn(),
  remove_collection_product: vi.fn(),
  move_collection_product: vi.fn(),
  search_candidates: vi.fn(),
  set_curator_note: vi.fn(),
  check_same_title: vi.fn(),
  create_collection: vi.fn(),
  update_collection: vi.fn(),
  set_collection_embed: vi.fn(),
}));
vi.mock("../actions", () => actions);
vi.mock("../status-actions", () => ({}));
vi.mock("../cover-actions", () => ({ remove_collection_cover: vi.fn() }));
vi.mock("../smart-actions", () => ({ preview_rule: vi.fn() }));

import type { CollectionDetail, CollectionProduct } from "../types";
import { SAME_TITLE_SAVED_WARNING } from "../warnings";
import { CollectionDetailView } from "./CollectionDetailView";

const ID = "00000000-0000-4000-8000-0000000000aa";
const COLLECTION: CollectionDetail = {
  id: ID,
  slug: "saglik-1a2b3c4d",
  title: "Sağlık",
  description: null,
  story_markdown: null,
  color_theme: null,
  area: null,
  kind: "theme",
  status: "draft",
  sprint_id: null,
  period_id: null,
  starts_on: null,
  ends_on: null,
  is_featured: false,
  first_published_at: null,
  allow_embed: false,
  cover: null,
  updated_at: "2026-12-15T22:30:00+00:00",
};

function product(id: string, archived = false): CollectionProduct {
  return {
    id,
    name: `Ürün ${id}`,
    team_name: null,
    maturity: "beta",
    cover_url: null,
    archived,
    curator_note: null,
  };
}
const [A, B, C, D] = [product("A"), product("B", true), product("C"), product("D")];

type Props = Partial<Parameters<typeof CollectionDetailView>[0]>;
function show(props: Props = {}) {
  return render(
    <CollectionDetailView
      collection={COLLECTION}
      contents={{ items: [A, B, C], hidden_count: 0 }}
      candidates={[A, D]}
      sprints={[{ value: "4", label: "Sprint 4" }]}
      periods={[]}
      same_title={false}
      {...props}
    />,
  );
}
const list = () => screen.getByRole("list", { name: "Koleksiyondaki ürünler" });
const order = () =>
  within(list())
    .getAllByText(/^Ürün /)
    .map((node) => node.textContent);
const button = (name: string) => screen.getByRole("button", { name });
const reply = (...items: CollectionProduct[]) => ({
  ok: true,
  contents: { items, hidden_count: 0 },
});

beforeEach(() => {
  vi.resetAllMocks();
  // jsdom onay penceresi açamaz; önceki testin geçmiş girdisi popstate üretebilir.
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("Tema ürünleri (AC-8.1.1-02)", () => {
  it("butonla taşır, odağı üründe tutar ve yeni sırayı duyurur", async () => {
    actions.move_collection_product.mockResolvedValue(reply(A, C, B));
    show();
    fireEvent.click(button("Ürün C ürününü yukarı taşı"));
    expect(order()).toEqual(["Ürün A", "Ürün C", "Ürün B"]);
    expect(actions.move_collection_product).toHaveBeenCalledWith(ID, "C", "B");
    expect(screen.getByText("Ürün C 2. sıraya taşındı.")).toBeInTheDocument();
    await waitFor(() => expect(button("Ürün C ürününü yukarı taşı")).toHaveFocus());
  });

  it("sürükleyip bırakınca sona taşır", async () => {
    actions.move_collection_product.mockResolvedValue(reply(B, C, A));
    show();
    const rows = within(list())
      .getAllByRole("listitem")
      .filter((row) => row.parentElement === list());
    fireEvent.dragStart(screen.getByTestId("drag-handle-A"));
    fireEvent.dragOver(rows[2]);
    await act(async () => fireEvent.drop(rows[2]));
    expect(actions.move_collection_product).toHaveBeenCalledWith(ID, "A", null);
    expect(order()).toEqual(["Ürün B", "Ürün C", "Ürün A"]);
  });

  it("işlem sürerken ikinci işlem başlatılmaz", async () => {
    let finish: (value: unknown) => void = () => {};
    actions.remove_collection_product.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    show();
    fireEvent.click(button("Ürün A ürününü koleksiyondan çıkar"));
    expect(button("Ürün C ürününü koleksiyondan çıkar")).toBeDisabled();
    expect(button("Ürün D ürününü koleksiyona ekle")).toBeDisabled();
    await act(async () => finish(reply(B, C)));
    expect(order()).toEqual(["Ürün B", "Ürün C"]);
    expect(button("Ürün C ürününü koleksiyondan çıkar")).toBeEnabled();
  });

  it("ürün ekler; ekli ürün yeniden eklenemez", async () => {
    actions.add_collection_product.mockResolvedValue(reply(A, B, C, D));
    show();
    expect(button("Ürün A koleksiyona eklendi")).toBeDisabled();
    await act(async () => fireEvent.click(button("Ürün D ürününü koleksiyona ekle")));
    expect(actions.add_collection_product).toHaveBeenCalledWith(ID, "D");
    expect(order()).toHaveLength(4);
  });

  it("hatada mesaj gösterir ve önceki ya da sunucudaki listeye döner", async () => {
    actions.remove_collection_product.mockResolvedValueOnce({ ok: false, error: "Olmadı." });
    show();
    await act(async () => fireEvent.click(button("Ürün A ürününü koleksiyondan çıkar")));
    expect(screen.getByText("Olmadı.")).toBeInTheDocument();
    expect(order()).toHaveLength(3);

    actions.remove_collection_product.mockResolvedValueOnce({
      ok: false,
      error: "Değişti.",
      contents: { items: [C], hidden_count: 0 },
    });
    await act(async () => fireEvent.click(button("Ürün A ürününü koleksiyondan çıkar")));
    expect(order()).toEqual(["Ürün C"]);
  });

  it("arar; sonuç yoksa ve okuma başarısızsa söyler", async () => {
    show();
    const search = async (value: string) => {
      fireEvent.change(screen.getByRole("searchbox"), { target: { value } });
      await act(async () => fireEvent.click(button("Ara")));
    };
    actions.search_candidates.mockResolvedValueOnce({ ok: true, data: [] });
    await search(" yok ");
    expect(actions.search_candidates).toHaveBeenCalledWith("yok");
    expect(screen.getByText(/“yok” aramasına uyan/)).toBeInTheDocument();
    actions.search_candidates.mockResolvedValueOnce({ ok: false, error: "Okunamadı." });
    await search("a");
    expect(screen.getByText("Okunamadı.")).toBeInTheDocument();
  });

  it("arşivlenen ürün rozetle kalır, yayından kalkan sayıyla bildirilir (AC-8.1.1-03)", () => {
    show({ contents: { items: [A, B], hidden_count: 2 } });
    expect(within(list()).getAllByText("Arşiv")).toHaveLength(1);
    expect(screen.getByText(/2 ürün yayında olmadığı için/)).toBeInTheDocument();
  });
});

describe("diğer türler", () => {
  it("Sprint'te liste salt okunurdur", () => {
    show({ collection: { ...COLLECTION, kind: "sprint", sprint_id: 4 } });
    expect(order()).toHaveLength(3);
    expect(screen.queryByRole("button", { name: /taşı|çıkar|Ara/ })).not.toBeInTheDocument();
    expect(screen.getByRole("combobox")).toHaveDisplayValue("Sprint 4");
  });

  it("Akıllı'da kural formu ve ürünler gösterilir", () => {
    const none = { category: [], platform: [], maturity: [], technology: [], source: [] };
    show({
      collection: { ...COLLECTION, kind: "smart" },
      contents: { items: [], hidden_count: 0 },
      smart: {
        rule: null,
        options: { ...none, sprint_id: [], period_id: [] },
        contents: { items: [A], pinned_ids: [], hidden_pin_ids: [], excluded: [], match_count: 1 },
      },
    });
    expect(screen.getByRole("form", { name: "Koleksiyon kuralı" })).toBeInTheDocument();
    expect(order()).toEqual(["Ürün A"]);
    // Yayımlama düğmesi Akıllı'nın kendi ürünlerine bakar (T-126 + T-128).
    expect(button("Yayımla")).toBeEnabled();
  });
});

describe("başlık ve liste", () => {
  it("oluşturma sonrası aynı başlık uyarısı gösterilir", () => {
    show({ same_title: true });
    expect(screen.getByText(SAME_TITLE_SAVED_WARNING)).toBeInTheDocument();
  });

  it("sunum, sahne ya da sunucu notu içermez (AC-8.1.1-05)", () => {
    const { container } = show();
    expect(container.textContent).not.toMatch(/sunum|sahne|sunucu notu/i);
  });

  it("durum eylemleri ve öne çıkan rozeti görünür (T-128)", () => {
    show({ collection: { ...COLLECTION, status: "published", is_featured: true } });
    expect(screen.getByText("Öne çıkan")).toBeInTheDocument();
    expect(button("Kapat")).toBeEnabled();
  });
});

describe("küratör notu (AC-8.1.3-02, -03)", () => {
  const noted = (curator_note: string | null) => ({ ...A, curator_note });
  const field = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: /^Küratörün notu/ });
  const write = (value: string) => fireEvent.change(field(), { target: { value } });
  const save = () => act(async () => fireEvent.click(button("Ürün A küratör notunu kaydet")));

  it("not ekler; sınır 160 karakter, odak alana ve geri butona geçer", async () => {
    actions.set_curator_note.mockResolvedValue(reply(noted("Yeni"), B, C));
    show();
    fireEvent.click(button("Ürün A için küratör notu ekle"));
    expect(field()).toHaveFocus();
    write("a".repeat(200));
    expect(screen.getByText("160/160")).toBeInTheDocument();
    write("Yeni");
    await save();
    expect(actions.set_curator_note).toHaveBeenCalledWith(ID, "A", "Yeni", null);
    expect(within(list()).getByText("Küratörün notu")).toBeInTheDocument();
    expect(within(list()).getByText("Yeni")).toBeInTheDocument();
    expect(button("Ürün A için küratör notunu düzenle")).toHaveFocus();
  });

  it("not değişmişse yazılan metin durur, güncel not gösterilir; ikinci kayıt ona koşulludur", async () => {
    actions.set_curator_note.mockResolvedValueOnce({
      ...reply(noted("Başkası")),
      ok: false,
      error: "Not değişti.",
    });
    show({ contents: { items: [noted("Eski")], hidden_count: 0 } });
    fireEvent.click(button("Ürün A için küratör notunu düzenle"));
    write("Benim");
    await save();
    expect(screen.getByText("Not değişti.")).toBeInTheDocument();
    expect(screen.getByText(/Kayıtlı not: “Başkası”/)).toBeInTheDocument();
    expect(field()).toHaveValue("Benim");

    actions.set_curator_note.mockResolvedValueOnce(reply(noted("Benim")));
    await save();
    expect(actions.set_curator_note).toHaveBeenLastCalledWith(ID, "A", "Benim", "Başkası");
    expect(within(list()).getByText("Benim")).toBeInTheDocument();
  });

  it("bağlantı koparsa metin durur", async () => {
    actions.set_curator_note.mockRejectedValue(new TypeError("Failed to fetch"));
    show();
    fireEvent.click(button("Ürün A için küratör notu ekle"));
    write("Yeni");
    await save();
    expect(screen.getByText(/Bağlantı yok/)).toBeInTheDocument();
    expect(field()).toHaveValue("Yeni");
  });

  it("Sprint'te de yazılır; ürün listeden düştüyse hata listenin üstünde kalır", async () => {
    actions.set_curator_note.mockResolvedValue({ ...reply(B), ok: false, error: "Artık yok." });
    show({ collection: { ...COLLECTION, kind: "sprint", sprint_id: 4 } });
    fireEvent.click(button("Ürün A için küratör notu ekle"));
    write("Yeni");
    await save();
    expect(screen.getAllByText("Artık yok.").length).toBeGreaterThan(0);
  });

  it("form ve not birlikte değiştiyse çıkışta tek uyarı çıkar, biri bitince koruma kalkmaz", () => {
    const confirm = vi.spyOn(window, "confirm").mockReturnValue(false);
    show();
    const link = document.createElement("a");
    link.href = "/baska";
    document.body.append(link);
    fireEvent.change(screen.getByRole("textbox", { name: /^Başlık/ }), {
      target: { value: "Başka" },
    });
    fireEvent.click(button("Ürün A için küratör notu ekle"));
    write("Yeni");
    fireEvent.click(link);
    expect(confirm).toHaveBeenCalledTimes(1);
    fireEvent.change(field(), { target: { value: "" } });
    fireEvent.click(link);
    expect(confirm).toHaveBeenCalledTimes(2);
    link.remove();
  });
});
