import { describe, expect, it } from "vitest";
import {
  move_item,
  next_position,
  plan_move,
  POSITION_STEP,
  type PositionedProduct,
} from "./ordering";
import { collection_slug } from "./slug";
import { has_same_title, hidden_products_text } from "./warnings";

function rows(...positions: number[]): PositionedProduct[] {
  return positions.map((position, index) => ({ product_id: "abcdef"[index], position }));
}

/** Güncellemeleri sırayla uygular; her adımda sıra benzersiz kalmalı. */
function apply(start: PositionedProduct[], changes: PositionedProduct[]): string {
  const current = new Map(start.map((row) => [row.product_id, row.position]));
  for (const change of changes) {
    expect([...current.values()]).not.toContain(change.position);
    current.set(change.product_id, change.position);
  }
  return [...current]
    .sort((a, b) => a[1] - b[1])
    .map(([id]) => id)
    .join("");
}

describe("sıralama (AC-8.1.1-02)", () => {
  it("yeni ürün sona, aralıklı eklenir", () => {
    expect(next_position([])).toBe(POSITION_STEP);
    expect(next_position(rows(5, 2))).toBe(5 + POSITION_STEP);
  });

  it.each([
    ["a", "c", "bacd"],
    ["a", null, "bcda"],
    ["d", "a", "dabc"],
    ["c", "b", "acbd"],
  ])("%s ürününü %s önüne tek güncellemeyle taşır", (id, before, expected) => {
    const start = rows(1024, 2048, 3072, 4096);
    const changes = plan_move(start, id, before)!;
    expect(changes).toHaveLength(1);
    expect(apply(start, changes)).toBe(expected);
  });

  it("arada yer kalmadıysa yeniden numaralar; her adımda sıra benzersiz kalır", () => {
    const start = rows(1, 2, 3, 4);
    const changes = plan_move(start, "d", "b")!;
    expect(apply(start, changes)).toBe("adbc");
  });

  it("yeniden numaralama yarıda kalırsa önceki sıra korunur", () => {
    const start = rows(1, 2, 3, 4);
    const changes = plan_move(start, "d", "b")!;
    for (let done = 0; done < changes.length - 1; done += 1) {
      const order = apply(start, changes.slice(0, done));
      expect(order.replace("d", "")).toBe("abc");
    }
  });

  it("yeri değişmeyen taşıma boş, bilinmeyen ürün null döner", () => {
    expect(plan_move(rows(1, 2), "a", "b")).toEqual([]);
    expect(plan_move(rows(1, 2), "b", null)).toEqual([]);
    expect(plan_move(rows(1, 2), "a", "a")).toEqual([]);
    expect(plan_move(rows(1, 2), "x", null)).toBeNull();
    expect(plan_move(rows(1, 2), "a", "x")).toBeNull();
  });

  it("move_item özgün listeyi değiştirmez, aralık dışını yok sayar", () => {
    const items = ["a", "b", "c"];
    expect(move_item(items, 0, 2)).toEqual(["b", "c", "a"]);
    expect(move_item(items, 0, 3)).toEqual(items);
    expect(items).toEqual(["a", "b", "c"]);
  });
});

describe("collection_slug", () => {
  const KEY = "1A2B3C4D-0000-4000-8000-000000000000";
  const DB_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

  it.each([
    ["İstanbul'dan Çıkan Işık Ürünleri", "istanbul-dan-cikan-isik-urunleri-1a2b3c4d"],
    ["Café & Déjà vu", "cafe-deja-vu-1a2b3c4d"],
    ["🚀🚀🚀", "koleksiyon-1a2b3c4d"],
  ])("%s", (title, expected) => {
    expect(collection_slug(title, KEY)).toBe(expected);
  });

  it("uzun başlıkta da veritabanı kuralına uyar", () => {
    for (let length = 50; length <= 80; length += 1) {
      expect(collection_slug(`${"a".repeat(length)} b c d e f`, KEY)).toMatch(DB_PATTERN);
    }
  });
});

describe("uyarılar (AC-8.1.1-03, -04)", () => {
  it("aynı başlık: boşluk ve Türkçe büyük/küçük harf farkı sayılmaz, I ile İ ayrıdır", () => {
    expect(has_same_title(" istanbul  ürünleri ", ["İSTANBUL ÜRÜNLERİ"])).toBe(true);
    expect(has_same_title("ISI", ["isi"])).toBe(false);
    expect(has_same_title("", [""])).toBe(false);
  });

  it("görünmeyen ürün sayısı metinde geçer", () => {
    expect(hidden_products_text(2)).toContain("2 ürün");
  });
});
