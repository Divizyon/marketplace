import { describe, expect, it } from "vitest";
import {
  EMPTY_RULE,
  free_pin_position,
  parse_rule,
  RULE_EMPTY_ERROR,
  RULE_INVALID_ERROR,
  same_rule,
  to_rule_values,
} from "./smart-rules";

const PERIOD = "00000000-0000-4000-8000-0000000000b1";

describe("parse_rule (AC-8.1.2-01)", () => {
  it("dolu filtreleri yazılacak biçime çevirir, boşları null yapar", () => {
    const values = { ...EMPTY_RULE, category: "web", sprint_id: "4", period_id: PERIOD };
    const parsed = parse_rule(values);
    expect(parsed).toEqual({
      ok: true,
      rule: {
        category: "web",
        platform: null,
        maturity: null,
        technology: null,
        source: null,
        sprint_id: 4,
        period_id: PERIOD,
        sort_by: "newest",
      },
    });
    if (parsed.ok) expect(same_rule(to_rule_values(parsed.rule), values)).toBe(true);
  });

  it("filtresiz kuralı reddeder", () => {
    expect(parse_rule({ ...EMPTY_RULE, sort_by: "name" })).toEqual({
      ok: false,
      error: RULE_EMPTY_ERROR,
    });
  });

  it.each([
    ["nesne değil", null],
    ["eksik alan", { category: "web", sort_by: "newest" }],
    ["sıralama", { ...EMPTY_RULE, category: "web", sort_by: "toString" }],
    ["sprint", { ...EMPTY_RULE, sprint_id: "4;" }],
    ["dönem", { ...EMPTY_RULE, period_id: "2026" }],
    ["metin olmayan", { ...EMPTY_RULE, category: ["web"] }],
    ["uzun kod", { ...EMPTY_RULE, category: "a".repeat(65) }],
  ])("geçersiz girdiyi reddeder: %s", (_name, input) => {
    expect(parse_rule(input)).toEqual({ ok: false, error: RULE_INVALID_ERROR });
  });
});

describe("free_pin_position", () => {
  it("boş olan ilk sırayı verir, üç sabit varken null döner", () => {
    expect(free_pin_position([])).toBe(1);
    expect(free_pin_position([1, 3])).toBe(2);
    expect(free_pin_position([3, 1, 2])).toBeNull();
  });
});
