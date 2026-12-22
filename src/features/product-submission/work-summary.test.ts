import { describe, expect, it } from "vitest";
import { summarize_work, type WorkProduct } from "./work-summary";

const product = (id: string, over: Partial<WorkProduct> = {}): WorkProduct => ({
  id,
  name: `Ürün ${id}`,
  slug: null,
  status: "draft",
  rejection_reason: null,
  updated_at: "2026-12-10T10:00:00Z",
  has_pending_revision: false,
  ...over,
});
const rejected = (id: string, over = {}) => product(id, { rejection_reason: "Eksik", ...over });
const live = (id: string, over = {}) =>
  product(id, { status: "published", slug: `urun-${id}`, ...over });
const text = (products: WorkProduct[]) => {
  const { sentence, detail } = summarize_work(products, false);
  return [sentence, detail].filter(Boolean).join(" ");
};

describe("summarize_work · beş öncelik, tekil ve çoğul", () => {
  it.each([
    [[rejected("1")], "1 ürünün düzeltme bekliyor. Ürün 1 için Program Ekibi not bıraktı."],
    [[rejected("1"), rejected("2")], "2 ürünün düzeltme bekliyor."],
    [[product("1")], "Taslağın seni bekliyor. Ürün 1 henüz incelemeye gönderilmedi."],
    [[product("1"), product("2")], "2 taslağın seni bekliyor."],
    [
      [product("1", { status: "pending_review" })],
      "1 ürünün incelemede. Karar çıkınca haber vereceğiz.",
    ],
    [
      [product("1", { status: "pending_review" }), live("2", { has_pending_revision: true })],
      "2 ürünün incelemede.",
    ],
    [[live("1")], "1 ürünün yayında. Vitrinde herkes görebiliyor."],
    [[live("1"), live("2")], "2 ürünün yayında."],
    [[product("1", { status: "archived" })], "Ürünlerini buradan takip edebilirsin."],
    [
      [product("1", { status: "archived" }), product("2", { status: "unpublished" })],
      "Ürünlerini buradan takip edebilirsin.",
    ],
  ])("%#", (products, expected) => {
    expect(text(products)).toBe(expected);
  });

  it("boş gerekçe düzeltme sayılmaz", () => {
    expect(text([rejected("1", { rejection_reason: "  " })])).toContain("Taslağın");
  });
});

describe("summarize_work · satırlar ve düğmeler", () => {
  const mixed = [
    live("yayin", { updated_at: "2026-12-20T10:00:00Z" }),
    live("revizyon", { has_pending_revision: true }),
    product("arsiv", { status: "archived" }),
    product("taslak-eski", { updated_at: "2026-12-01T10:00:00Z" }),
    product("taslak-yeni", { updated_at: "2026-12-05T10:00:00Z" }),
    rejected("ret", { updated_at: "2026-11-01T10:00:00Z" }),
  ];

  it("karışık durumda en öncelikli grup yazılır; en çok 3 satır, eşitlikte yeni önde", () => {
    const summary = summarize_work(mixed, false);
    expect(summary.sentence).toBe("1 ürünün düzeltme bekliyor.");
    expect(summary.rows.map((r) => r.id)).toEqual(["ret", "taslak-yeni", "taslak-eski"]);
    expect(summary.mobile).toEqual({ label: "Düzelt", href: "/products/ret", urgent: true });
    expect(summary.desktop).toMatchObject({ label: "Ürünlerim (6)", href: "/products" });
    expect([summary.tag, summary.pending]).toEqual(["1 düzeltme", true]);
  });

  it("satırdaki durum, düğme ve adres", () => {
    const rows = [
      ...summarize_work([mixed[0], mixed[1], mixed[2]], false).rows,
      ...summarize_work([rejected("r"), product("t"), live("adressiz", { slug: null })], false)
        .rows,
    ];
    expect(rows.map((r) => [r.status, r.action, r.href, r.urgent])).toEqual([
      ["Güncelleme incelemede", "Gör", "/products/revizyon", false],
      ["Yayında", "Gör", "/showcase/urun-yayin", false],
      ["Arşivlendi", "Gör", "/products/arsiv", false],
      ["Düzeltme bekliyor", "Düzelt", "/products/r", true],
      ["Taslak", "Devam et", "/products/t", true],
      ["Yayında", "Gör", "/products/adressiz", false],
    ]);
  });

  it("3 üründe düğmede sayı yok, bekleyen iş yoksa mobil düğme Ürünlerim", () => {
    const summary = summarize_work([live("1"), live("2"), live("3")], false);
    expect(summary.desktop?.label).toBe("Ürünlerim");
    expect(summary.mobile).toEqual({ label: "Ürünlerim", href: "/products", urgent: false });
    expect([summary.tag, summary.pending]).toEqual(["3 yayında", false]);
  });

  it("adı boş taslak Adsız Taslak yazılır", () => {
    const summary = summarize_work([product("1", { name: "" })], false);
    expect(summary.rows[0].name).toBe("Adsız Taslak");
    expect(summary.detail).toBe("Adsız Taslak henüz incelemeye gönderilmedi.");
  });

  it("ürünsüz kişi: yetkisi varsa Ürün ekle, yoksa yalnız selam", () => {
    expect(summarize_work([], true)).toMatchObject({
      sentence: "İlk ürününü ekle.",
      desktop: { label: "Ürün ekle", href: "/products/new", urgent: true },
      mobile: { label: "Ürün ekle", href: "/products/new", urgent: true },
      rows: [],
      tag: null,
      pending: false,
    });
    expect(summarize_work([], false)).toMatchObject({
      sentence: null,
      detail: null,
      desktop: null,
      mobile: null,
      rows: [],
    });
  });
});
