import { describe, expect, it } from "vitest";
import { initials } from "./avatar";

describe("initials", () => {
  it("harfle başlayan ilk iki kelimenin baş harflerini alır, rakamla başlayanı atlar", () => {
    expect(initials("Seed Katılımcı", "03")).toBe("SK");
    expect(initials("Seed Katılımcı 03", "")).toBe("SK");
    expect(initials("03", "Seed Katılımcı")).toBe("SK");
  });

  it("simgeyle başlayan kelimeleri atlar", () => {
    expect(initials("#divizyon", "-test Ali Veli")).toBe("AV");
  });

  it("tr-TR kurallarıyla büyük harfe çevirir", () => {
    expect(initials("ilker", "çelik")).toBe("İÇ");
    expect(initials("ilker çelik", "")).toBe("İÇ");
    expect(initials("ılgın", "iğde")).toBe("Iİ");
  });

  it("harfle başlayan tek kelime varsa tek harf döner; tek harfli kelimeleri normal sayar", () => {
    expect(initials("Ayşe", "")).toBe("A");
    expect(initials("Ahmet", "03")).toBe("A");
    expect(initials("A", "")).toBe("A");
    expect(initials("A", "B")).toBe("AB");
  });

  it("ad boşsa ya da harfle başlayan kelime yoksa '?' döner", () => {
    expect(initials("", "")).toBe("?");
    expect(initials("   ", "  ")).toBe("?");
    expect(initials("03", "99")).toBe("?");
    expect(initials("---", "@@@")).toBe("?");
  });
});
