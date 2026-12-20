import { describe, expect, it } from "vitest";
import { firstNameOf, initialsOf } from "./account";

describe("Hesap avatarı baş harfleri", () => {
  it("adın ilk ve son kelimesinin baş harfi, Türkçe büyük harfle", () => {
    expect(initialsOf("ilknur  Deniz yılmaz", "x@example.com")).toBe("İY");
    expect(initialsOf("Ali", "x@example.com")).toBe("A");
  });

  it("ad yoksa e-postanın ilk harfi, o da yoksa soru işareti", () => {
    expect(initialsOf(null, "ozan@example.com")).toBe("O");
    expect(initialsOf("  ", "")).toBe("?");
    expect(initialsOf(null, undefined)).toBe("?");
  });

  it("karşılama yalnız ilk adı kullanır", () => {
    expect(firstNameOf("Ayşe Nur Kaya")).toBe("Ayşe");
    expect(firstNameOf(null)).toBeNull();
    expect(firstNameOf(" ")).toBeNull();
  });
});
