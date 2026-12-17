import { describe, expect, it } from "vitest";
import { isShareCardVersion, shareCardPath, shareCardVersion } from "./share-card-version";

// Sentetik veri.
const FIELDS = { name: "Ayşe", surname: "Yılmaz", headline: "Ön yüz", avatar_url: "u1/a.jpg" };

describe("shareCardVersion (AC-7.1.1-05, PO kararı 17 Ara · koşul 2)", () => {
  it("aynı kart aynı sürümü verir; 16 haneli onaltılık", () => {
    const version = shareCardVersion(FIELDS);
    expect(version).toBe(shareCardVersion({ ...FIELDS }));
    expect(isShareCardVersion(version)).toBe(true);
  });

  it("fotoğraf değişince, gizlenince, ad ya da başlık değişince sürüm değişir", () => {
    const base = shareCardVersion(FIELDS);
    for (const changed of [
      { ...FIELDS, avatar_url: "u1/b.jpg" },
      { ...FIELDS, avatar_url: null },
      { ...FIELDS, name: "Ayşen" },
      { ...FIELDS, headline: null },
    ]) {
      expect(shareCardVersion(changed)).not.toBe(base);
    }
  });

  it("sürüm dosya adını açık etmez", () => {
    expect(shareCardVersion(FIELDS)).not.toContain("u1");
  });

  it("geçersiz sürüm biçimi", () => {
    for (const value of ["", "abc", "ZZZZZZZZZZZZZZZZ", "0123456789abcdef0", "../x"]) {
      expect(isShareCardVersion(value)).toBe(false);
    }
  });

  it("adres profil adresinin altındadır", () => {
    expect(shareCardPath("00000000-0000-4000-8000-000000000001", "0123456789abcdef")).toBe(
      "/participants/00000000-0000-4000-8000-000000000001/share-card/0123456789abcdef",
    );
  });
});
