import { describe, expect, it } from "vitest";
import { parseProfileVisibility } from "./schemas";

function fd(value?: string): FormData {
  const form_data = new FormData();
  if (value !== undefined) form_data.set("is_public", value);
  return form_data;
}

describe("parseProfileVisibility (T-109)", () => {
  it("yalnız 'true' ve 'false' kabul edilir", () => {
    expect(parseProfileVisibility(fd("true"))).toEqual({ ok: true, is_public: true });
    expect(parseProfileVisibility(fd("false"))).toEqual({ ok: true, is_public: false });
  });

  it.each(["", "on", "1", "TRUE", "yes"])("'%s' reddedilir", (value) => {
    expect(parseProfileVisibility(fd(value))).toEqual({ ok: false });
  });

  it("alan yoksa reddedilir", () => {
    expect(parseProfileVisibility(fd())).toEqual({ ok: false });
  });
});
