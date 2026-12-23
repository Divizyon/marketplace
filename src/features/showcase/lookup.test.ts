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
  video_url: null,
  support_email: null,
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

  it("platform kodlarını ve partner kimliğini etiket çözümü için taşır", () => {
    const partnerId = "00000000-0000-4000-8000-000000000009";
    expect(toLookup(row({ partner_id: partnerId }))).toMatchObject({
      kind: "found",
      platforms: ["web"],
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

describe("toLookup · video ve destek e-postası (T-028)", () => {
  it("video adresini tek tip YouTube/Loom biçimine çevirir (AC-3.2.1-02)", () => {
    expect(toLookup(row({ video_url: "https://youtu.be/dQw4w9WgXcQ" }))).toMatchObject({
      videoUrl: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
  });

  it.each([null, "", "https://www.dailymotion.com/video/x7tgad0", "javascript:alert(1)"])(
    "geçersiz video (%s) null döner (AC-3.2.1-04)",
    (video_url) => {
      expect(toLookup(row({ video_url }))).toMatchObject({ videoUrl: null });
    },
  );

  it("destek e-postasını kırparak taşır (AC-3.2.1-03)", () => {
    expect(toLookup(row({ support_email: "  destek@ornek.com " }))).toMatchObject({
      supportEmail: "destek@ornek.com",
    });
  });

  it.each([
    null,
    "",
    "   ",
    "destek",
    "a@b@ornek.com",
    "destek@ornek.com?cc=x@y.com",
    "a b@ornek.com",
  ])("gösterilemeyecek e-posta (%s) null döner (AC-3.2.1-04)", (support_email) => {
    expect(toLookup(row({ support_email }))).toMatchObject({ supportEmail: null });
  });
});
