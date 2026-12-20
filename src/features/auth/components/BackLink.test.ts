import { describe, expect, it } from "vitest";
import { has_in_site_previous } from "./BackLink";

function fake_window(opts: { index?: number; length?: number; referrer?: string }): Window {
  return {
    navigation: opts.index === undefined ? undefined : { currentEntry: { index: opts.index } },
    history: { length: opts.length ?? 1 },
    document: { referrer: opts.referrer ?? "" },
    location: { origin: "https://marketplace.test" },
  } as unknown as Window;
}

describe("has_in_site_previous", () => {
  it("Navigation API'de önceki site girişi varsa true (referrer boş olsa da)", () => {
    expect(has_in_site_previous(fake_window({ index: 2, length: 3 }))).toBe(true);
  });

  it("doğrudan açılışta (ilk giriş) false", () => {
    expect(has_in_site_previous(fake_window({ index: 0, length: 4 }))).toBe(false);
  });

  it("API yoksa aynı kaynaklı referrer'a bakar", () => {
    expect(
      has_in_site_previous(fake_window({ length: 2, referrer: "https://marketplace.test/saved" })),
    ).toBe(true);
    expect(has_in_site_previous(fake_window({ length: 2, referrer: "https://kotu.site/" }))).toBe(
      false,
    );
  });
});
