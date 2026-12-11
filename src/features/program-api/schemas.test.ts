import { describe, expect, it } from "vitest";
import { is_product_id, parse_list_params } from "./schemas";

const parse = (query: string) => parse_list_params(new URLSearchParams(query));

describe("parse_list_params", () => {
  it("AC-5.1.1-03: varsayılan page 1 ve page_size 100", () => {
    expect(parse("")).toEqual({ ok: true, value: { page: 1, page_size: 100, since: null } });
  });

  it("AC-5.1.1-03: page_size en fazla 100; fazlası ve geçersiz sayılar reddedilir", () => {
    expect(parse("page=2&page_size=100")).toMatchObject({ ok: true, value: { page: 2 } });
    for (const q of ["page_size=101", "page_size=0", "page=0", "page=-1", "page=1.5", "page=abc"]) {
      expect(parse(q).ok, q).toBe(false);
    }
  });

  it("AC-5.1.1-04: offset Postgres int sınırını aşan page 400 olur", () => {
    expect(parse("page=21474837&page_size=100").ok).toBe(true);
    expect(parse("page=21474838&page_size=100").ok).toBe(false);
    expect(parse("page=999999999").ok).toBe(false);
  });

  it("AC-5.1.3-01: since UTC'ye çevrilir", () => {
    expect(parse("since=2026-12-10T00:00:00Z")).toMatchObject({
      ok: true,
      value: { since: "2026-12-10T00:00:00.000Z" },
    });
    expect(parse("since=2026-12-10T03:00:00%2B03:00")).toMatchObject({
      ok: true,
      value: { since: "2026-12-10T00:00:00.000Z" },
    });
  });

  it("AC-5.1.3-03: bozuk since reddedilir", () => {
    for (const q of [
      "since=dun",
      "since=2026-12-10",
      "since=2026-12-10T00:00:00",
      "since=2026-13-10T00:00:00Z",
      "since=2026-02-30T00:00:00Z",
      "since=2026-12-10T24:00:00Z",
      "since=",
    ]) {
      expect(parse(q).ok, q).toBe(false);
    }
  });
});

describe("is_product_id", () => {
  it("AC-5.1.1-04: UUID olmayan kimlik ürün sayılmaz", () => {
    expect(is_product_id("7c1e2b40-9a3d-4f1e-8b2c-1d5e6f7a8b90")).toBe(true);
    expect(is_product_id("stilagi")).toBe(false);
  });
});
