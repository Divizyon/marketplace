// @vitest-environment node
import { describe, expect, it } from "vitest";
import { EMPTY_COLLECTION_QUERY, collection_href, parse_collection_query } from "./public-filters";

const OPTIONS = {
  category: [
    { value: "web", label: "Web" },
    { value: "game", label: "Oyun" },
  ],
  maturity: [{ value: "beta", label: "Beta" }],
  platform: [],
};

describe("koleksiyon filtre adresi", () => {
  it("bilinmeyen ve tekrar eden değeri atar, metni sadeleştirir", () => {
    expect(
      parse_collection_query(
        { q: "  a   b ", category: ["game", "web", "web", "yok"], platform: "ios", page: "3" },
        OPTIONS,
      ),
    ).toEqual({ q: "a b", category: ["web", "game"], maturity: [], platform: [], page: 3 });
  });

  it.each(["0", "-1", "1.5", "abc", "99999999999999999999"])("geçersiz sayfa: %s", (page) => {
    expect(parse_collection_query({ page }, OPTIONS).page).toBe(1);
  });

  it("aramayı 100 karakterde keser", () => {
    expect(parse_collection_query({ q: "ş".repeat(120) }, OPTIONS).q).toBe("ş".repeat(100));
  });

  it("boş seçimi ve 1. sayfayı adrese yazmaz; seçim adresten aynen geri okunur", () => {
    expect(collection_href("ai", EMPTY_COLLECTION_QUERY)).toBe("/collections/ai");
    const query = {
      q: "kart & ev",
      category: ["web", "game"],
      maturity: ["beta"],
      platform: [],
      page: 2,
    };
    const href = collection_href("ai", query);
    expect(href).toBe(
      "/collections/ai?q=kart+%26+ev&category=web&category=game&maturity=beta&page=2",
    );
    const params = new URLSearchParams(href.split("?")[1]);
    const raw = Object.fromEntries([...params.keys()].map((key) => [key, params.getAll(key)]));
    expect(parse_collection_query(raw, OPTIONS)).toEqual(query);
  });
});
