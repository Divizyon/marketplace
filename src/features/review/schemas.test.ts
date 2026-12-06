import { describe, expect, it } from "vitest";
import { hasActiveReviewFilters, parseReviewQueueFilter } from "./schemas";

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
});
