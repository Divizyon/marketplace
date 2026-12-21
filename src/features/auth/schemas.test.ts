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
  it("site içi yolları korur", () => {
    expect(safeRedirectPath("/review")).toBe("/review");
    expect(safeRedirectPath("/")).toBe("/");
  });

  it("dış adresleri Ürünlerim'e çevirir", () => {
    expect(safeRedirectPath("https://kotu.site")).toBe("/products");
    expect(safeRedirectPath("//kotu.site")).toBe("/products");
    expect(safeRedirectPath("/\\kotu.site")).toBe("/products");
  });

  it("tarayıcının çift eğik çizgiye çevirdiği girdileri Ürünlerim'e çevirir", () => {
    // Tarayıcı URL'deki tab ve satır sonlarını siler: "/\t/kotu.site" → "//kotu.site".
    expect(safeRedirectPath("/\t/kotu.site")).toBe("/products");
    expect(safeRedirectPath("/\n/kotu.site")).toBe("/products");
    expect(safeRedirectPath("/\r/kotu.site")).toBe("/products");
    expect(safeRedirectPath("/\u0000/kotu.site")).toBe("/products");
    expect(safeRedirectPath("/ /kotu.site")).toBe("/products");
    expect(safeRedirectPath("/urun\\kotu.site")).toBe("/products");
  });

  it("giriş sayfasının kendisine yönlendirmez (döngü)", () => {
    expect(safeRedirectPath("/login")).toBe("/products");
    expect(safeRedirectPath("/login?next=%2Freview")).toBe("/products");
    expect(safeRedirectPath("/login/x")).toBe("/products");
  });

  it("sorgu ve parça içeren site içi yolları korur", () => {
    expect(safeRedirectPath("/showcase/urun")).toBe("/showcase/urun");
    expect(safeRedirectPath("/showcase/urun?yorum=1#yorumlar")).toBe("/showcase/urun?yorum=1#yorumlar");
    expect(safeRedirectPath("/loginx")).toBe("/loginx");
  });

  it("ürün sayfasında sonra=kaydet|begen değerlerini geçirir", () => {
    expect(safeRedirectPath("/showcase/urun?sonra=kaydet")).toBe("/showcase/urun?sonra=kaydet");
    expect(safeRedirectPath("/showcase/urun?sonra=begen")).toBe("/showcase/urun?sonra=begen");
  });

  it("geçersiz sonra değerini parametresiz yola çevirir", () => {
    expect(safeRedirectPath("/showcase/urun?sonra=sil")).toBe("/showcase/urun");
    expect(safeRedirectPath("/showcase/urun?sonra=")).toBe("/showcase/urun");
    expect(safeRedirectPath("/showcase/urun?sonra=kaydet&sonra=begen")).toBe("/showcase/urun");
    expect(safeRedirectPath("/showcase/urun?sonra=KAYDET")).toBe("/showcase/urun");
  });

  it("ürün sayfası dışında sonra parametresini siler", () => {
    expect(safeRedirectPath("/products?sonra=kaydet")).toBe("/products");
    expect(safeRedirectPath("/showcase?sonra=kaydet")).toBe("/showcase");
    expect(safeRedirectPath("/showcase/urun/yorum?sonra=begen")).toBe("/showcase/urun/yorum");
  });

  it("sonra yanında başka sorgu parametresi varsa yalnız sonra silinir", () => {
    expect(safeRedirectPath("/showcase/urun?yorum=1&sonra=kaydet")).toBe("/showcase/urun?yorum=1");
  });

  it("sonra için kaçış karakterleri ve döngü yine reddedilir", () => {
    expect(safeRedirectPath("/showcase/urun?sonra=kaydet\n")).toBe("/products");
    expect(safeRedirectPath("/showcase/urun?sonra=kay det")).toBe("/products");
    expect(safeRedirectPath("/\t/showcase/urun?sonra=kaydet")).toBe("/products");
    expect(safeRedirectPath("//kotu.site/showcase/urun?sonra=kaydet")).toBe("/products");
    expect(safeRedirectPath("/login?next=%2Fshowcase%2Furun%3Fsonra%3Dkaydet")).toBe("/products");
  });

  it("next yoksa Ürünlerim'e gider", () => {
    expect(safeRedirectPath(undefined)).toBe("/products");
    expect(safeRedirectPath(null)).toBe("/products");
    expect(safeRedirectPath(["/review"])).toBe("/products");
  });
});
