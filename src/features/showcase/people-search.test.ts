import { describe, expect, it } from "vitest";
import {
  filterAndRankPeople,
  foldTurkishSearch,
  personInitials,
  type PublicProfileSearchRow,
} from "./people-search";

const row = (overrides: Partial<PublicProfileSearchRow>): PublicProfileSearchRow => ({
  user_id: "00000000-0000-4000-8000-000000000001",
  name: "Ahmet",
  surname: "Yılmaz",
  headline: "Frontend Geliştirici",
  avatar_url: null,
  ...overrides,
});

describe("foldTurkishSearch", () => {
  it("Türkçe İ/i ve I/ı eşleşmelerini korur (İstanbul / istanbul / ISTANBUL / ıstanbul)", () => {
    expect(foldTurkishSearch("İstanbul")).toBe("istanbul");
    expect(foldTurkishSearch("istanbul")).toBe("istanbul");
    expect(foldTurkishSearch("ISTANBUL")).toBe("istanbul");
    expect(foldTurkishSearch("ıstanbul")).toBe("istanbul");
    expect(foldTurkishSearch("I\u0307stanbul")).toBe("istanbul");
    expect(foldTurkishSearch("Işık")).toBe(foldTurkishSearch("ışık"));
    expect(foldTurkishSearch("IŞIK")).toBe(foldTurkishSearch("ışık"));
  });
});

describe("filterAndRankPeople", () => {
  const rows: PublicProfileSearchRow[] = [
    row({
      user_id: "00000000-0000-4000-8000-000000000001",
      name: "İbrahim",
      surname: "Işık",
      headline: "Ürün Tasarımcısı",
      avatar_url: "u1/photo.webp",
    }),
    row({
      user_id: "00000000-0000-4000-8000-000000000002",
      name: "Deniz",
      surname: "Kaya",
      headline: "İstanbul ekibinde mobil geliştirici",
    }),
    row({
      user_id: "00000000-0000-4000-8000-000000000003",
      name: "Ahmet",
      surname: "İstanbul",
      headline: "Backend Geliştirici",
    }),
    row({
      user_id: "00000000-0000-4000-8000-000000000004",
      name: null,
      surname: null,
      headline: "Adsız",
    }),
    row({
      user_id: null,
      name: "Kimliksiz",
      surname: "Kişi",
      headline: null,
    }),
  ];

  it("Türkçe İ/i ve I/ı ile ad, soyad ve başlıkta arar; soyad/ad eşleşmesi başlıktan üstte gelir", () => {
    const res = filterAndRankPeople(rows, "ISTANBUL");
    expect(res.map((p) => p.user_id)).toEqual([
      "00000000-0000-4000-8000-000000000003",
      "00000000-0000-4000-8000-000000000002",
    ]);
    expect(res[0]).toEqual({
      user_id: "00000000-0000-4000-8000-000000000003",
      name: "Ahmet İstanbul",
      headline: "Backend Geliştirici",
      avatar_url: null,
      profile_href: "/participants/00000000-0000-4000-8000-000000000003",
    });
  });

  it("çok sözcüklü ad-soyad aramasını sıradan bağımsız eşleştirir", () => {
    expect(filterAndRankPeople(rows, "ışık ibrahim").map((p) => p.name)).toEqual(["İbrahim Işık"]);
    expect(filterAndRankPeople(rows, "IBRAHIM ISIK")).toEqual([]);
    expect(filterAndRankPeople(rows, "IBRAHIM IŞIK").map((p) => p.name)).toEqual(["İbrahim Işık"]);
  });

  it("boş sorguda boş liste döner ve limit uygular", () => {
    expect(filterAndRankPeople(rows, "   ")).toEqual([]);
    expect(filterAndRankPeople(rows, "i", 1)).toHaveLength(1);
  });
});

describe("personInitials", () => {
  it("Türkçe büyük harfle baş harf üretir", () => {
    expect(personInitials("İbrahim Işık")).toBe("İI");
    expect(personInitials("ilker")).toBe("İL");
  });
});
