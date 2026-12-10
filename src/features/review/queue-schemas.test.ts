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

  it("TS-F2.1-008: geçerli sprint kimliğini sayıya çevirir", () => {
    const filter = parseReviewQueueFilter({ sprint: " 12 " });
    expect(filter).toEqual({ sprint: 12 });
    expect(hasActiveReviewFilters(filter)).toBe(true);
    expect(parseReviewQueueFilter({ sprint: ["4", "5"] })).toEqual({ sprint: 4 });
  });

  it("TS-F2.1-008: geçersiz sprint değerlerini yok sayar", () => {
    for (const sprint of ["0", "-1", "abc", "4.5", "012", "1e3", "", "1234567890123456"]) {
      expect(parseReviewQueueFilter({ sprint })).toEqual({});
    }
    expect(parseReviewQueueFilter({ sprint: "123456789012345" })).toEqual({
      sprint: 123456789012345,
    });
  });

  it("team parametresini okumaz", () => {
    expect(parseReviewQueueFilter({ team: "ekip-1" })).toEqual({});
  });
});
