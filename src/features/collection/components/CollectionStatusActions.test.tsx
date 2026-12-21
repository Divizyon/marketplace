import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({
  publish_collection: vi.fn(),
  update_collection_schedule: vi.fn(),
  close_collection: vi.fn(),
  delete_collection: vi.fn(),
  feature_collection: vi.fn(),
  unfeature_collection: vi.fn(),
}));
vi.mock("../status-actions", () => actions);

import type { CollectionDetail, CollectionListItem } from "../types";
import { CollectionList } from "./CollectionList";
import { CollectionListFilters } from "./CollectionListFilters";
import { CollectionStatusActions } from "./CollectionStatusActions";
import { CollectionVersionProvider, useCollectionVersion } from "./CollectionVersion";

const TODAY = "2026-12-15";
const ID = "00000000-0000-4000-8000-0000000000aa";
const DRAFT: CollectionDetail = {
  id: ID,
  slug: "saglik",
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
  allow_embed: false,
  cover: null,
  first_published_at: null,
  updated_at: "v1",
};
const LIVE: CollectionDetail = { ...DRAFT, status: "published", first_published_at: "x" };

/** Formun gördüğü ortak sürüm. */
function Version() {
  return <output>{useCollectionVersion("yok")[0]}</output>;
}
const show = (collection: CollectionDetail, product_count = 1, rule_match_count?: number) =>
  render(
    <CollectionVersionProvider updated_at={collection.updated_at}>
      <CollectionStatusActions
        collection={collection}
        product_count={product_count}
        rule_match_count={rule_match_count}
        today={TODAY}
      />
      <Version />
    </CollectionVersionProvider>,
  );
const buttons = () => screen.getAllByRole("button").map((node) => node.textContent);
const click = async (name: string, scope = screen.getByRole("region")) =>
  act(async () => fireEvent.click(within(scope).getByRole("button", { name })));
const confirm = (name: string) => click(name, screen.getByRole("dialog"));
const set_date = (label: RegExp, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  // jsdom <dialog> yöntemlerini uygulamaz.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});

describe("eylemler (US-8.1.4)", () => {
  it.each([
    ["hiç yayımlanmamış taslak", DRAFT, ["Yayımla", "Taslağı sil"]],
    ["yayında", LIVE, ["Tarihleri düzenle", "Öne çıkar", "Kapat"]],
    [
      "öne çıkan",
      { ...LIVE, is_featured: true },
      ["Tarihleri düzenle", "Öne çıkarmayı kaldır", "Kapat"],
    ],
    ["günü gelmemiş", { ...LIVE, starts_on: "2026-12-20" }, ["Tarihleri düzenle", "Kapat"]],
    ["kapalı", { ...LIVE, status: "closed" }, ["Yeniden yayımla"]],
  ] as [string, CollectionDetail, string[]][])("%s", (_name, collection, expected) => {
    show(collection);
    expect(buttons()).toEqual(expected);
  });

  it("ürün yoksa yayımlanamaz ve nedeni yazar", () => {
    show(DRAFT, 0);
    const button = screen.getByRole("button", { name: "Yayımla" });
    expect(button).toBeDisabled();
    expect(button).toHaveAccessibleDescription("Yayımlamak için en az bir ürün gerekir.");
  });
});

describe("yayımlama (AC-8.1.4-01)", () => {
  it("onay ister, tarihleri gönderir, yeni sürümü ekranla paylaşır", async () => {
    actions.publish_collection.mockResolvedValue({ ok: true, updated_at: "v2" });
    show(DRAFT);
    await click("Yayımla");
    expect(actions.publish_collection).not.toHaveBeenCalled();
    set_date(/^Başlangıç/, "2026-12-20");
    await confirm("Yayımla");
    expect(actions.publish_collection).toHaveBeenCalledExactlyOnceWith(ID, "v1", {
      starts_on: "2026-12-20",
      ends_on: "",
    });
    expect(screen.getByText("Koleksiyon yayımlandı.")).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByText("v2")).toBeInTheDocument();
  });

  it("geçersiz tarihte pencere açık kalır, istek gitmez", async () => {
    show(DRAFT);
    await click("Yayımla");
    set_date(/^Bitiş/, "2026-12-14");
    await confirm("Yayımla");
    expect(screen.getByText("Bitiş tarihi bugünden önce olamaz.")).toBeInTheDocument();
    expect(actions.publish_collection).not.toHaveBeenCalled();
  });

  it("yeniden yayımlarken geçmiş bitiş tarihi boş gelir", async () => {
    show({ ...LIVE, status: "closed", ends_on: "2026-12-01" });
    await click("Yeniden yayımla");
    expect(screen.getByLabelText(/^Bitiş/)).toHaveValue("");
  });

  it("vazgeçince istek gitmez", async () => {
    show(DRAFT);
    await click("Taslağı sil");
    await confirm("Vazgeç");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(actions.delete_collection).not.toHaveBeenCalled();
  });
});

describe("sonuçlar", () => {
  it("öne çıkarma tek tıkla çalışır (AC-8.1.4-02)", async () => {
    actions.feature_collection.mockResolvedValue({ ok: true, updated_at: "v2" });
    show(LIVE);
    await click("Öne çıkar");
    expect(actions.feature_collection).toHaveBeenCalledWith(ID, "v1");
    expect(screen.getByText("Koleksiyon öne çıkarıldı.")).toBeInTheDocument();
  });

  it("koleksiyon arada değiştiyse güncel hali yüklemeyi önerir", async () => {
    actions.close_collection.mockResolvedValue({ ok: false, stale: true, error: "Değişti." });
    show(LIVE);
    await click("Kapat");
    await confirm("Kapat");
    expect(screen.getByRole("alert")).toHaveTextContent("Değişti.");
    expect(screen.getByRole("button", { name: "Güncel hali yükle" })).toBeInTheDocument();
    expect(screen.getByText("v1")).toBeInTheDocument();
  });

  it("beklenmeyen hata ekranı düşürmez", async () => {
    actions.unfeature_collection.mockRejectedValue(new Error("x"));
    show({ ...LIVE, is_featured: true });
    await click("Öne çıkarmayı kaldır");
    expect(screen.getByRole("alert")).toHaveTextContent("İşlem tamamlanamadı.");
  });
});

describe("akıllı koleksiyonda kurala uyan ürün (AC-8.1.2-02)", () => {
  const WARNING = "Kurala uyan ürün kalmadı";

  it("yalnız sabitlenen ürünle yayımlanamaz, nedeni yazar", () => {
    show({ ...DRAFT, kind: "smart" }, 2, 0);
    expect(screen.getByRole("button", { name: "Yayımla" })).toBeDisabled();
    expect(screen.getByText(/Sabitlenen ürünler tek başına yetmez/)).toBeInTheDocument();
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });

  it("yayındayken 0'a düşerse uyarır, koleksiyon yayında kalır", () => {
    const { unmount } = show({ ...LIVE, kind: "smart" }, 2, 0);
    expect(screen.getByText(WARNING)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Kapat" })).toBeEnabled();
    unmount();
    show({ ...LIVE, kind: "smart" }, 2, 1);
    expect(screen.queryByText(WARNING)).not.toBeInTheDocument();
  });
});

describe("yönetim listesi (AC-8.1.4-04)", () => {
  const ITEM: CollectionListItem = {
    id: ID,
    title: "Sağlık",
    kind: "theme",
    status: "published",
    starts_on: null,
    ends_on: null,
    is_featured: true,
    product_count: 3,
    rule_match_count: null,
    view_count: 1234,
    last_activity_at: "2026-12-15T22:30:00+00:00",
  };

  it("ilk 5 koleksiyonu gösterir, kalanı Diğer (2) ile açar (CU-z8r3fee69f)", () => {
    const many = Array.from({ length: 7 }, (_, index) => ({
      ...ITEM,
      id: `many-${index}`,
      title: `Koleksiyon ${index + 1}`,
    }));
    render(<CollectionList items={many} filtered={false} />);
    expect(screen.getAllByRole("link", { name: /^Koleksiyon/ })).toHaveLength(5);
    fireEvent.click(screen.getByRole("button", { name: "2 koleksiyon daha göster" }));
    expect(screen.getAllByRole("link", { name: /^Koleksiyon/ })).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /daha göster/ })).toBeNull();
  });

  it("tür, durum, öne çıkan, sayılar ve İstanbul gününü yazar", () => {
    render(
      <CollectionList items={[ITEM, { ...ITEM, id: "2", product_count: null }]} filtered={false} />,
    );
    const [, first, second] = screen.getAllByRole("row");
    expect(within(first).getByRole("link", { name: "Sağlık" })).toHaveAttribute(
      "href",
      `/review/collections/${ID}`,
    );
    const cells = (row: HTMLElement) =>
      within(row)
        .getAllByRole("cell")
        .map((cell) => cell.textContent);
    expect(cells(first).slice(1)).toEqual([
      "Tema",
      "YayındaÖne çıkan",
      "3",
      "1.234",
      "16 Ara 2026",
    ]);
    expect(cells(second)[3]).toBe("—");
  });

  it("kurala uyan ürünü kalmayan yayındaki koleksiyonu işaretler; taslağı işaretlemez", () => {
    const empty = { ...ITEM, kind: "smart" as const, rule_match_count: 0 };
    render(
      <CollectionList items={[empty, { ...empty, id: "2", status: "draft" }]} filtered={false} />,
    );
    const [, live, draft] = screen.getAllByRole("row");
    expect(live).toHaveTextContent("Kurala uyan ürün kalmadı");
    expect(draft).not.toHaveTextContent("Kurala uyan ürün kalmadı");
  });

  it("boş liste ile sonuçsuz filtre ayrı mesaj verir", () => {
    const { rerender } = render(<CollectionList items={[]} filtered={false} />);
    expect(screen.getByText(/Henüz koleksiyon yok/)).toBeInTheDocument();
    rerender(<CollectionList items={[]} filtered />);
    expect(screen.getByText(/Bu filtrelere uyan koleksiyon yok/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Filtreleri temizle" })).toHaveAttribute(
      "href",
      "/review/collections",
    );
  });

  it("filtre formu seçili değerleri gösterir ve adrese gönderir", () => {
    render(<CollectionListFilters filter={{ statuses: ["draft"], kinds: [] }} />);
    expect(screen.getByRole("checkbox", { name: "Taslak" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Tema" })).not.toBeChecked();
    expect(screen.getByRole("search")).toHaveFormValues({ status: ["draft"] });
    expect(screen.getByRole("link", { name: "Filtreleri temizle" })).toBeInTheDocument();
  });
});

describe("koleksiyon listesi · arama ve Diğer (CU-z8r3fee69f)", () => {
  it("arama alanı mevcut GET formunun içindedir ve değerle dolu gelir", () => {
    render(<CollectionListFilters filter={{ statuses: [], kinds: [], q: "ıstanbul" }} />);
    const input = screen.getByRole("searchbox", { name: "Başlıkta ara" });
    expect(screen.getByRole("search")).toContainElement(input);
    expect(input).toHaveAttribute("name", "q");
    expect(input).toHaveValue("ıstanbul");
  });

  it("arama sonucu yoksa aranan metinle mesaj verir", () => {
    render(<CollectionList items={[]} filtered q="ıstanbul" />);
    expect(screen.getByText("“ıstanbul” için sonuç bulunamadı.")).toBeInTheDocument();
  });
});
