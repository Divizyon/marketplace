import { describe, expect, it } from "vitest";
import { parseSignInInput, safeRedirectPath } from "./schemas";

function form(values: Record<string, string>) {
  const fd = new FormData();
  Object.entries(values).forEach(([k, v]) => fd.set(k, v));
  return fd;
}

describe("parseSignInInput", () => {
  it("geçerli girişi kabul eder ve e-postadaki boşlukları temizler", () => {
    const r = parseSignInInput(form({ email: "  test@ornek.dev ", password: "gizli123" }));
    expect(r).toEqual({ ok: true, data: { email: "test@ornek.dev", password: "gizli123" } });
  });

  it("hatalı e-posta ve boş şifre için alan hatası döner", () => {
    const r = parseSignInInput(form({ email: "gecersiz", password: "" }));
    expect(r.ok).toBe(false);
    if (!r.ok) {
      expect(r.fieldErrors.email).toBeDefined();
      expect(r.fieldErrors.password).toBeDefined();
    }
  });
});

describe("safeRedirectPath", () => {
  it("site içi yolları korur, dış adresleri ana sayfaya çevirir", () => {
    expect(safeRedirectPath("/products")).toBe("/products");
    expect(safeRedirectPath("https://kotu.site")).toBe("/");
    expect(safeRedirectPath("//kotu.site")).toBe("/");
    expect(safeRedirectPath(null)).toBe("/");
  });
});
