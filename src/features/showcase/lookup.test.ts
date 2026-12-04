import { describe, expect, it } from "vitest";
import { toLookup, type PublicProductRow } from "./lookup";

const row = (over: Partial<PublicProductRow> = {}): PublicProductRow => ({
  name: "Örnek",
  summary: "Özet",
  description: "Açıklama",
  category: "Web",
  maturity: "beta",
  status: "published",
  updated_at: "2026-11-28T10:00:00Z",
  is_deleted: false,
  ...over,
});

describe("toLookup", () => {
  it("Yayında ürünü açar", () => {
    const r = toLookup(row());
    expect(r.kind).toBe("found");
    if (r.kind === "found") expect(r.product.isArchived).toBe(false);
  });

  it("Arşivlendi ürünü arşiv işaretiyle açar", () => {
    const r = toLookup(row({ status: "archived" }));
    expect(r.kind === "found" && r.product.isArchived).toBe(true);
  });

  it.each(["draft", "pending_review", "unpublished"] as const)("%s ürün 404 verir", (status) => {
    expect(toLookup(row({ status }))).toEqual({ kind: "not_found" });
  });

  it("silinmiş ürün durumundan bağımsız 'Ürün bulunamadı' ekranına gider", () => {
    expect(toLookup(row({ is_deleted: true }))).toEqual({ kind: "deleted" });
    expect(toLookup(row({ is_deleted: true, status: "draft" }))).toEqual({ kind: "deleted" });
  });

  it("kayıt yoksa 404 verir", () => {
    expect(toLookup(null)).toEqual({ kind: "not_found" });
  });
});
