import { describe, expect, it } from "vitest";
import { commentAuthorName, parseCommentBody } from "./comment-rules";

describe("parseCommentBody (T-154)", () => {
  it("baştaki ve sondaki boşluk/satır sonunu kırpar, içteki satır sonlarını korur", () => {
    expect(parseCommentBody("  \n İlk satır\nikinci \t\r\n")).toEqual({
      ok: true,
      body: "İlk satır\nikinci",
    });
  });

  it.each([
    ["boş", ""],
    ["yalnız boşluk", "   \n  "],
    ["tek karakter (kırpıldıktan sonra)", "  a  "],
  ])("2 karakterden kısa yorumu reddeder: %s", (_, value) => {
    expect(parseCommentBody(value)).toEqual({ ok: false, error: "Yorum en az 2 karakter olmalı." });
  });

  it("sınırlar dahil: 2 ve 1000 karakter geçer, 1001 geçmez", () => {
    expect(parseCommentBody("ab").ok).toBe(true);
    expect(parseCommentBody("a".repeat(1000)).ok).toBe(true);
    expect(parseCommentBody("a".repeat(1001))).toEqual({
      ok: false,
      error: "Yorum en fazla 1000 karakter olabilir.",
    });
  });

  it("karakter sayısı kod noktasıyla sayılır (veritabanındaki char_length gibi)", () => {
    expect(parseCommentBody("👍".repeat(1000)).ok).toBe(true);
    expect(parseCommentBody("👍").ok).toBe(false);
  });

  it("metin olmayan değeri reddeder", () => {
    expect(parseCommentBody(undefined).ok).toBe(false);
    expect(parseCommentBody(42).ok).toBe(false);
  });
});

describe("commentAuthorName (T-154)", () => {
  it("ad ve soyadı birleştirir", () => {
    expect(commentAuthorName("Ada", "Deneme")).toBe("Ada Deneme");
    expect(commentAuthorName("Ada", null)).toBe("Ada");
  });

  it("ad yoksa (kapalı profil) 'Divizyon katılımcısı' döner", () => {
    expect(commentAuthorName(null, null)).toBe("Divizyon katılımcısı");
    expect(commentAuthorName("  ", "")).toBe("Divizyon katılımcısı");
  });
});
