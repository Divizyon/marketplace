import { describe, expect, it } from "vitest";
import { toLookup, type PublicProductRow } from "./lookup";

const row = (over: Partial<PublicProductRow> = {}): PublicProductRow => ({
  id: "00000000-0000-4000-8000-000000000001",
  name: "Örnek",
  summary: "Özet",
  description: "Açıklama",
  category: "Web",
  platform: "web",
  partner_id: null,
  maturity: "beta",
  status: "published",
  updated_at: "2026-11-28T10:00:00Z",
  ...over,
});

describe("toLookup", () => {
  it("Yayında ürünü açar", () => {
    const r = toLookup(row());
    expect(r.kind).toBe("found");
    if (r.kind === "found") {
      expect(r.product.isArchived).toBe(false);
      expect(r.productId).toBe(row().id);
    }
  });

  it("platform kodunu ve partner kimliğini etiket çözümü için taşır", () => {
    const partnerId = "00000000-0000-4000-8000-000000000009";
    expect(toLookup(row({ partner_id: partnerId }))).toMatchObject({
      kind: "found",
      platform: "web",
      partnerId,
    });
  });

  it("Arşivlendi ürünü arşiv işaretiyle açar", () => {
    const r = toLookup(row({ status: "archived" }));
    expect(r.kind === "found" && r.product.isArchived).toBe(true);
  });

  it.each(["draft", "pending_review", "unpublished"] as const)("%s ürün 404 verir", (status) => {
    expect(toLookup(row({ status }))).toEqual({ kind: "not_found" });
  });

  it("bilinmeyen ya da boş durum 404 verir", () => {
    expect(toLookup(row({ status: "rejected" }))).toEqual({ kind: "not_found" });
    expect(toLookup(row({ status: null }))).toEqual({ kind: "not_found" });
  });

  it("tarihsiz satır 404 verir (görünüm tipi nullable)", () => {
    expect(toLookup(row({ updated_at: null }))).toEqual({ kind: "not_found" });
  });

  it("kayıt yoksa (silinmiş ürün dahil, görünüm satır döndürmez) 404 verir", () => {
    expect(toLookup(null)).toEqual({ kind: "not_found" });
  });
});
