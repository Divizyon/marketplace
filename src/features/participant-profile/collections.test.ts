import { describe, expect, it } from "vitest";
import { buildProfileCollections } from "./collections";

// Sentetik veri.
const OWN = [
  { product_id: "a", card: { name: "Ürün a", coverUrl: null } },
  { product_id: "b", card: { name: "Ürün b", coverUrl: "https://example.invalid/b.webp" } },
];
const row = (id: string, title: string, cover_path: string | null = null) => ({
  id,
  slug: id,
  title,
  cover_path,
});
const member = (collection_id: string, product_id: string) => ({ collection_id, product_id });

describe("buildProfileCollections (T-194)", () => {
  it("bütün ürünleri sayar, kişinin ürünlerini koleksiyon sırasıyla adlandırır", () => {
    const [collection] = buildProfileCollections(
      [row("c1", "Kısa Metraj")],
      [member("c1", "x"), member("c1", "b"), member("c1", "a"), member("c2", "a")],
      OWN,
      new Map(),
    );
    expect(collection).toMatchObject({ product_count: 3, product_names: ["Ürün b", "Ürün a"] });
  });

  it("kapak: yüklenmiş kapak, yoksa kişinin kapaklı ürünü, o da yoksa null", () => {
    const covers = new Map<string, string | null>([
      ["c1.webp", "https://example.invalid/c1.webp"],
      ["c2.webp", null],
    ]);
    const urls = buildProfileCollections(
      [row("c1", "A", "c1.webp"), row("c2", "B", "c2.webp"), row("c3", "C")],
      [member("c1", "b"), member("c2", "b"), member("c3", "a")],
      OWN,
      covers,
    ).map((c) => c.cover_url);
    expect(urls).toEqual([
      "https://example.invalid/c1.webp",
      "https://example.invalid/b.webp",
      null,
    ]);
  });

  it("çok ürünlü önce, eşitlikte Türkçe başlık sırası; kişinin ürünü yoksa çizilmez", () => {
    const titles = buildProfileCollections(
      [row("c1", "Işık"), row("c2", "Çizgi"), row("c3", "Sahne"), row("c4", "Boş")],
      [
        member("c1", "a"),
        member("c2", "a"),
        member("c3", "a"),
        member("c3", "b"),
        member("c4", "x"),
      ],
      OWN,
      new Map(),
    ).map((c) => c.title);
    expect(titles).toEqual(["Sahne", "Çizgi", "Işık"]);
  });
});
