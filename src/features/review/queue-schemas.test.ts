import { describe, expect, it } from "vitest";
import { hasActiveReviewFilters, parseReviewQueueFilter } from "./queue-schemas";

describe("parseReviewQueueFilter", () => {
  it("boş parametrelerde boş filtre döner", () => {
    expect(parseReviewQueueFilter({})).toEqual({});
    expect(hasActiveReviewFilters({})).toBe(false);
  });

  it("geçerli status ve source değerlerini ayıklar", () => {
    const filter = parseReviewQueueFilter({
      status: "revision",
      source: "  program_ekibi  ",
    });
    expect(filter).toEqual({ status: "revision", source: "program_ekibi" });
    expect(hasActiveReviewFilters(filter)).toBe(true);
  });

  it("dizi parametrelerde ilk değeri kullanır", () => {
    expect(
      parseReviewQueueFilter({
        status: ["pending_review", "revision"],
        source: ["hackathon", "mezun"],
      }),
    ).toEqual({ status: "pending_review", source: "hackathon" });
  });

  it("tanınmayan status ve geçersiz source değerlerini yok sayar", () => {
    expect(
      parseReviewQueueFilter({
        status: "published",
        source: "geçersiz kaynak!",
      }),
    ).toEqual({});
  });

  it("AC-04: geçerli owner (UUID) değerini küçük harfe çevirerek ayıklar", () => {
    const filter = parseReviewQueueFilter({ owner: " 00000000-0000-4000-8000-0000000000AB " });
    expect(filter).toEqual({ owner: "00000000-0000-4000-8000-0000000000ab" });
    expect(hasActiveReviewFilters(filter)).toBe(true);
  });

  it("AC-04: geçersiz owner değerini yok sayar", () => {
    expect(parseReviewQueueFilter({ owner: "ada-kaya" })).toEqual({});
    expect(parseReviewQueueFilter({ owner: "00000000-0000-4000-8000-00000000000" })).toEqual({});
    expect(parseReviewQueueFilter({ owner: "" })).toEqual({});
  });

  it("sprint ve team parametrelerini okumaz", () => {
    expect(parseReviewQueueFilter({ sprint: "12", team: "ekip-1" })).toEqual({});
  });
});
