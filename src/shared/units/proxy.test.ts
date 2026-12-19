// @vitest-environment node
import { NextRequest, NextResponse } from "next/server";
import { describe, expect, it } from "vitest";
import { applyUnitSelection } from "./proxy";

const request = (url: string, cookie?: string) =>
  new NextRequest(new URL(url, "http://localhost"), {
    headers: cookie ? { cookie } : undefined,
  });

describe("applyUnitSelection", () => {
  it("adresteki geçerli birimi çereze yazar", () => {
    const res = applyUnitSelection(request("/top?birim=animasyon"), NextResponse.next());
    expect(res.cookies.get("birim")?.value).toBe("animasyon");
    expect(res.headers.get("location")).toBeNull();
  });

  it("çerez zaten aynıysa yeniden yazmaz", () => {
    const res = applyUnitSelection(
      request("/?birim=yazilim", "birim=yazilim"),
      NextResponse.next(),
    );
    expect(res.cookies.get("birim")).toBeUndefined();
  });

  it("tumu çerezi siler ve parametresiz adrese yönlendirir", () => {
    const session = NextResponse.next();
    session.cookies.set("sb-oturum", "x");
    const res = applyUnitSelection(request("/categories?birim=tumu&q=a", "birim=yazilim"), session);
    expect(res.headers.get("location")).toBe("http://localhost/categories?q=a");
    expect(res.cookies.get("birim")?.value).toBe("");
    expect(res.cookies.get("sb-oturum")?.value).toBe("x");
  });

  it("bozuk değere ve parametresiz isteğe dokunmaz", () => {
    expect(applyUnitSelection(request("/?birim=xx"), NextResponse.next()).cookies.getAll()).toEqual(
      [],
    );
    const plain = NextResponse.next();
    expect(applyUnitSelection(request("/"), plain)).toBe(plain);
  });

  it("oturum yönlendirmesini bozmaz", () => {
    const redirect = NextResponse.redirect(new URL("http://localhost/login"));
    expect(applyUnitSelection(request("/products?birim=tumu"), redirect)).toBe(redirect);
  });
});
