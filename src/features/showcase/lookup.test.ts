import { describe, expect, it } from "vitest";
import { toLookup, type PublicProductRow } from "./lookup";

const row = (over: Partial<PublicProductRow> = {}): PublicProductRow => ({
  name: "Örnek",
  summary: "Özet",
  description: "Açıklama",
  category: "Web",
  maturity: "beta",
  status: "yayinda",
  guncellenme_zamani: "2026-11-28T10:00:00Z",
  silindi_mi: false,
  ...over,
});

describe("toLookup", () => {
  it("Yayında ürünü açar", () => {
    const r = toLookup(row());
    expect(r.kind).toBe("found");
    if (r.kind === "found") expect(r.product.isArchived).toBe(false);
  });

  it("Arşivlendi ürünü arşiv işaretiyle açar", () => {
    const r = toLookup(row({ status: "arsivlendi" }));
    expect(r.kind === "found" && r.product.isArchived).toBe(true);
  });

  it.each(["taslak", "inceleme_bekliyor", "yayindan_kaldirildi"] as const)(
    "%s ürün 404 verir",
    (status) => {
      expect(toLookup(row({ status }))).toEqual({ kind: "not_found" });
    },
  );

  it("silinmiş ürün durumundan bağımsız 'Ürün bulunamadı' ekranına gider", () => {
    expect(toLookup(row({ silindi_mi: true }))).toEqual({ kind: "deleted" });
    expect(toLookup(row({ silindi_mi: true, status: "taslak" }))).toEqual({ kind: "deleted" });
  });

  it("kayıt yoksa 404 verir", () => {
    expect(toLookup(null)).toEqual({ kind: "not_found" });
  });
});
