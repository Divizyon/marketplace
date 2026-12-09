import { describe, expect, it } from "vitest";
import { checkHttpsUrl, parseVideoUrl } from "./links";

describe("checkHttpsUrl (AC-1.2.2-02, AC-3.2.1-01)", () => {
  it("https adresi kabul eder ve kırpar", () => {
    expect(checkHttpsUrl("  https://demo.example.com/app  ")).toEqual({
      ok: true,
      url: "https://demo.example.com/app",
    });
  });

  it.each([
    ["", "required"],
    ["   ", "required"],
    ["http://demo.example.com", "not_https"],
    ["javascript:alert(1)", "not_https"],
    ["demo.example.com", "invalid"],
    ["https://", "invalid"],
    ["https://intranet", "invalid"],
    ["https://kullanici:parola@demo.example.com", "invalid"],
    [`https://example.com/${"a".repeat(2100)}`, "too_long"],
  ])("%s → %s", (input, error) => {
    expect(checkHttpsUrl(input)).toEqual({ ok: false, error });
  });
});

describe("parseVideoUrl (AC-1.2.2-04, AC-3.2.1-02)", () => {
  it("YouTube kimliğini ve tek tip adresi döner", () => {
    expect(parseVideoUrl("https://youtu.be/dQw4w9WgXcQ")).toEqual({
      provider: "youtube",
      id: "dQw4w9WgXcQ",
      url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    });
  });

  it("Loom kimliğini ve tek tip adresi döner", () => {
    expect(parseVideoUrl("https://loom.com/embed/0123456789abcdef")).toEqual({
      provider: "loom",
      id: "0123456789abcdef",
      url: "https://www.loom.com/share/0123456789abcdef",
    });
  });

  it.each([
    "",
    "http://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtube.com.kotu.example/watch?v=dQw4w9WgXcQ",
    "https://www.youtube.com/watch?v=dQw4w9WgXc%22",
    "https://vimeo.com/123456",
  ])("%s → reddedilir", (input) => {
    expect(parseVideoUrl(input)).toBeNull();
  });
});
