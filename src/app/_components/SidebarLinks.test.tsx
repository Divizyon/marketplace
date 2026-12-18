import { render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SidebarLinks } from "./SidebarLinks";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

const SAVED = [{ slug: "ornek-urun", name: "Örnek Ürün", summary: "Sentetik", category: "" }];

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
});

afterEach(() => {
  window.localStorage.clear();
  vi.unstubAllGlobals();
});

const link = (name: string) => screen.queryByRole("link", { name });

describe("SidebarLinks: kişisel listelerin görünürlüğü (T-153, PO kararı 18 Ara)", () => {
  it("girişsiz: kayıt olsa da Kaydettiklerin ve Son baktıkların yok", () => {
    window.localStorage.setItem("dvz:saved", JSON.stringify(SAVED));
    render(<SidebarLinks signedIn={false} />);

    expect(link("Kaydettiklerin")).toBeNull();
    expect(link("Son baktıkların")).toBeNull();
    expect(link("Vitrin")).toBeInTheDocument();
  });

  it("girişli + kayıt yok: Kaydettiklerin yok, Son baktıkların var", () => {
    render(<SidebarLinks signedIn />);

    expect(link("Kaydettiklerin")).toBeNull();
    expect(link("Son baktıkların")).toBeInTheDocument();
  });

  it("girişli + en az bir kayıt: Kaydettiklerin var", () => {
    window.localStorage.setItem("dvz:saved", JSON.stringify(SAVED));
    render(<SidebarLinks signedIn />);

    expect(link("Kaydettiklerin")).toHaveAttribute("href", "/saved");
    expect(link("Son baktıkların")).toBeInTheDocument();
  });
});
