import { describe, expect, it } from "vitest";
import { isProtectedPath } from "./protected-routes";

describe("isProtectedPath", () => {
  it("ürün ekibi ve Program Ekibi alanlarını korur", () => {
    expect(isProtectedPath("/products")).toBe(true);
    expect(isProtectedPath("/products/new")).toBe(true);
    expect(isProtectedPath("/review")).toBe(true);
  });

  it("vitrin ve giriş sayfasını korumaz", () => {
    expect(isProtectedPath("/")).toBe(false);
    expect(isProtectedPath("/showcase/ornek-urun")).toBe(false);
    expect(isProtectedPath("/login")).toBe(false);
    expect(isProtectedPath("/productsx")).toBe(false);
  });
});
